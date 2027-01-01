// 웹에서 WebAssembly 로 도는 C++ (tools/desk 의 desk.cpp, forge.cpp) 를 이 게임 안에서 그대로 쓴다.
// 그 코드가 부르는 WebGL 함수들을 같은 이름으로 데스크톱 OpenGL 에 잇는다. 부르는 파일마다 따로 담기도록 이름 없는 곳에 둔다.
#pragma once
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include "panel.hpp"
#pragma clang diagnostic ignored "-Wunused-variable"
#pragma clang diagnostic ignored "-Wunused-const-variable"
#pragma clang diagnostic ignored "-Wunused-value"
#pragma clang diagnostic ignored "-Wcomma"

#define KIT
#define JS(name)
#define EXPORT(name) inline

namespace {
namespace Kit {
GLuint screen = 0; // 그 코드가 화면(0 번)이라고 여기는 곳
const char HEADER[] = "#version 430 core\nprecision highp float;\nprecision highp int;\n"
                      "float pow0(float x,float y){ return fract(y)!=0.?pow(max(x,0.),y):mod(y,2.)==0.?pow(abs(x),y):sign(x)*pow(abs(x),y); }\n"
                      "vec2 pow0(vec2 x,vec2 y){ return pow(max(x,0.),y); } vec3 pow0(vec3 x,vec3 y){ return pow(max(x,0.),y); }\n#define pow pow0\n"; // render.cpp 와 같다
template <class F> int fresh(F f) { GLuint i = 0; f(1, &i); return (int)i; }

int glCreateShader(int type) { return (int)::glCreateShader((GLenum)type); }
void glShaderSource(int sh, const char *, int, const char *b, int n) {
  const char *p[2] = {HEADER, b};
  const GLint l[2] = {(GLint)sizeof HEADER - 1, n};
  ::glShaderSource((GLuint)sh, 2, p, l), ::glCompileShader((GLuint)sh);
}
int glCreateProgram(int v, int f) {
  const GLuint p = ::glCreateProgram();
  ::glAttachShader(p, (GLuint)v), ::glAttachShader(p, (GLuint)f), ::glLinkProgram(p), ::glDeleteShader((GLuint)v), ::glDeleteShader((GLuint)f);
  return (int)p;
}
int glUniformLocation(int p, const char *s, int n) {
  if (GLint ok = 0; ::glGetProgramiv((GLuint)p, GL_LINK_STATUS, &ok), !ok) { char log[2048] = ""; ::glGetProgramInfoLog((GLuint)p, sizeof log, nullptr, log); throw std::runtime_error(string("셰이더: ") + log); }
  return ::glGetUniformLocation((GLuint)p, string(s, (size_t)n).c_str());
}
void glUseProgram(int p) { ::glUseProgram((GLuint)p); }
void glUniform1i(int u, int v) { ::glUniform1i(u, v); }
void glUniform1f(int u, float v) { ::glUniform1f(u, v); }
void glUniform2f(int u, float a, float b) { ::glUniform2f(u, a, b); }
void glUniform3f(int u, float a, float b, float c) { ::glUniform3f(u, a, b, c); }
void glUniform4f(int u, float a, float b, float c, float d) { ::glUniform4f(u, a, b, c, d); }
void glUniformMatrix(int u, const float *m) { ::glUniformMatrix4fv(u, 1, GL_FALSE, m); }
void glUniformMatrices(int u, const float *m, int n) { ::glUniformMatrix4fv(u, n, GL_FALSE, m); }
int glCreateBuffer() { return fresh(::glGenBuffers); }
void glBindBuffer(int t, int b) { ::glBindBuffer((GLenum)t, (GLuint)b); }
void glBufferData(int t, const void *p, int n, int usage) { ::glBufferData((GLenum)t, n, p, (GLenum)usage); }
void glBufferSubData(int t, int off, const void *p, int n) { ::glBufferSubData((GLenum)t, off, n, p); }
int glCreateVertexArray() { return fresh(::glGenVertexArrays); }
void glBindVertexArray(int v) { ::glBindVertexArray((GLuint)v); }
void glVertexAttrib(int loc, int size, int stride, int off, int div) { ::glEnableVertexAttribArray((GLuint)loc), ::glVertexAttribPointer((GLuint)loc, size, GL_FLOAT, GL_FALSE, stride, (void *)(size_t)off); if (div) ::glVertexAttribDivisor((GLuint)loc, (GLuint)div); }
void glDrawElementsInstanced(int m, int n, int t, int off, int k) { ::glDrawElementsInstanced((GLenum)m, n, (GLenum)t, (void *)(size_t)off, k); }
void glDrawArraysInstanced(int m, int first, int n, int k) { ::glDrawArraysInstanced((GLenum)m, first, n, k); }
int glCreateTexture() { return fresh(::glGenTextures); }
void glDeleteTexture(int t) { const GLuint i = (GLuint)t; ::glDeleteTextures(1, &i); }
void glActiveTexture(int i) { ::glActiveTexture(GL_TEXTURE0 + (GLenum)i); }
void glBindTexture(int t, int id) { ::glBindTexture((GLenum)t, (GLuint)id); }
void glTexImage(int lv, int ifmt, int w, int h, int fmt, int type) { ::glTexImage2D(GL_TEXTURE_2D, lv, ifmt, w, h, 0, (GLenum)fmt, (GLenum)type, nullptr); }
void glTexFloat(int ifmt, int w, int h, const float *p) { ::glTexImage2D(GL_TEXTURE_2D, 0, ifmt, w, h, 0, GL_RGBA, GL_FLOAT, p); }
void glTexParam(int k, int v) { ::glTexParameteri(GL_TEXTURE_2D, (GLenum)k, v); }
void glTexAniso(float v) { ::glTexParameterf(GL_TEXTURE_2D, ANISOTROPY, v); }
void glGenerateMipmap() { ::glGenerateMipmap(GL_TEXTURE_2D); }
int glCreateFramebuffer() { return fresh(::glGenFramebuffers); }
void glDeleteFramebuffer(int f) { const GLuint i = (GLuint)f; ::glDeleteFramebuffers(1, &i); }
void glBindFramebuffer(int t, int f) { ::glBindFramebuffer((GLenum)t, f ? (GLuint)f : screen); }
void glFramebufferTexture(int att, int t) { ::glFramebufferTexture2D(GL_FRAMEBUFFER, (GLenum)att, GL_TEXTURE_2D, (GLuint)t, 0); }
void glDrawBuffers(int n) { const GLenum to[4] = {GL_COLOR_ATTACHMENT0, GL_COLOR_ATTACHMENT0 + 1, GL_COLOR_ATTACHMENT0 + 2, GL_COLOR_ATTACHMENT0 + 3}; ::glDrawBuffers(n, to); }
void glViewport(int w, int h) { ::glViewport(0, 0, w, h); }
void glEnable(int c) { ::glEnable((GLenum)c); }
void glDisable(int c) { ::glDisable((GLenum)c); }
void glDepthMask(int v) { ::glDepthMask((GLboolean)(v != 0)); }
void glBlendFunc(int s, int d) { ::glBlendFunc((GLenum)s, (GLenum)d); }
void glClear(float r, float g, float b, float a, int mask) { ::glClearColor(r, g, b, a), ::glClear((GLbitfield)mask); }
} // namespace Kit
} // namespace

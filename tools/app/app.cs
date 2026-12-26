// 윈도우용 게임 프로그램. 자기 창에 게임을 띄우고, 켤 때마다 새 버전을 받아 둔다.
// 게임 파일은 옆의 game 폴더에, 저장한 것(이름, 설정, 전적)은 data 폴더에 둔다. 설치한 폴더 밖에는 아무것도 쓰지 않는다.
// 만들기: tools\app\build.ps1 (윈도우에 들어 있는 컴파일러를 쓰므로 C# 5 까지의 문법만 쓴다)
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

static class Program {
  public const string Name = "Soul of Shadows", Host = "soul-of-shadows.example";
  public static readonly string Site = Environment.GetEnvironmentVariable("SOUL_OF_SHADOWS_SITE") ?? "https://gunhe7.github.io/soul-of-shadows/"; // 시험할 때는 다른 주소에서 새 버전을 받게 할 수 있다
  public static readonly string Dir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
  public static readonly string Game = Path.Combine(Dir, "game"), Lib = Path.Combine(Dir, "lib");
  public static readonly string Data = Path.Combine(Dir, "data");

  [STAThread]
  static void Main(string[] a) {
    Application.EnableVisualStyles();
    Application.SetCompatibleTextRenderingDefault(false);
    if (a.Length == 1 && a[0] == "/uninstall") { Remover.Ask(); return; }
    if (a.Length == 2 && a[0] == "/remove") { Remover.Run(a[1]); return; }
    AppDomain.CurrentDomain.AssemblyResolve += (s, e) => {
      string f = Path.Combine(Lib, new AssemblyName(e.Name).Name + ".dll");
      return File.Exists(f) ? Assembly.LoadFrom(f) : null;
    };
    bool first;
    using (new Mutex(true, "SoulOfShadows.Game", out first)) {
      if (!first) { Native.Raise(Name); return; } // 이미 켜져 있으면 그 창을 앞으로 가져온다
      Start();
    }
  }
  [MethodImpl(MethodImplOptions.NoInlining)]
  static void Start() { Application.Run(new GameWindow()); }
}

static class Native {
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string cls, string title);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int how);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  public static void Raise(string title) {
    IntPtr h = FindWindow(null, title);
    if (h == IntPtr.Zero) return;
    if (IsIconic(h)) ShowWindow(h, 9);
    SetForegroundWindow(h);
  }
}

class GameWindow : Form {
  readonly WebView2 web = new WebView2();
  readonly Label note = new Label();
  readonly string memo = Path.Combine(Program.Data, "window.txt");
  bool full, leaving;
  Rectangle room; // 창으로 볼 때의 자리

  public GameWindow() {
    Text = Program.Name;
    BackColor = Color.Black;
    Icon = new Icon(Assembly.GetExecutingAssembly().GetManifestResourceStream("icon.ico"));
    AutoScaleMode = AutoScaleMode.None;
    MinimumSize = new Size(960, 600);
    StartPosition = FormStartPosition.Manual;
    Rectangle w = Screen.PrimaryScreen.WorkingArea;
    int cx = Math.Min(w.Width * 4 / 5, w.Height * 4 / 5 * 16 / 9), cy = cx * 9 / 16;
    room = new Rectangle(w.X + (w.Width - cx) / 2, w.Y + (w.Height - cy) / 2, cx, cy);
    bool big = true;
    try { // 지난번의 모습: 전체 화면인지, 창의 자리
      int[] m = File.ReadAllText(memo).Split(',').Select(int.Parse).ToArray();
      Rectangle r = new Rectangle(m[1], m[2], m[3], m[4]);
      big = m[0] == 1;
      if (r.Width >= 960 && r.Height >= 600 && Screen.AllScreens.Any(s => s.WorkingArea.IntersectsWith(r))) room = r;
    } catch { }
    Bounds = room;
    if (big) SetFull(true);

    note.Dock = DockStyle.Fill;
    note.TextAlign = ContentAlignment.MiddleCenter;
    note.ForeColor = Color.FromArgb(233, 199, 127);
    note.Font = new Font("Malgun Gothic", 13f);
    web.Dock = DockStyle.Fill;
    web.DefaultBackgroundColor = Color.Black;
    web.Visible = false;
    Controls.Add(web);
    Controls.Add(note);
  }

  protected override async void OnShown(EventArgs e) {
    base.OnShown(e);
    Activate();
    try {
      Directory.CreateDirectory(Program.Data);
      Task<bool> fresh = Task.Run(() => Updater.Run(t => { try { BeginInvoke((Action)(() => note.Text = t)); } catch { } }));
      CoreWebView2Environment.SetLoaderDllFolderPath(Program.Lib);
      CoreWebView2EnvironmentOptions o = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
      CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Data, "web"), o);
      await web.EnsureCoreWebView2Async(env);
      if (await fresh) await web.CoreWebView2.Profile.ClearBrowsingDataAsync(CoreWebView2BrowsingDataKinds.DiskCache); // 옛 그림이 남지 않게
      Prepare(web.CoreWebView2);
      web.CoreWebView2.Navigate("https://" + Program.Host + "/index.html");
      web.Visible = true;
      note.Visible = false;
      web.Focus();
    } catch (WebView2RuntimeNotFoundException) {
      if (MessageBox.Show(this, "게임을 여는 데 필요한 마이크로소프트의 WebView2가 이 컴퓨터에 없습니다.\n마이크로소프트의 내려받기 페이지를 열까요?", Program.Name, MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes) Process.Start("https://developer.microsoft.com/microsoft-edge/webview2/#download");
      Close();
    } catch (Exception x) {
      MessageBox.Show(this, "게임을 열지 못했습니다. 다시 설치하면 고쳐질 수 있습니다.\n\n" + x.Message, Program.Name, MessageBoxButtons.OK, MessageBoxIcon.Error);
      Close();
    }
  }

  void Prepare(CoreWebView2 w) {
    CoreWebView2Settings s = w.Settings;
    s.AreBrowserAcceleratorKeysEnabled = false; // F5, Ctrl+F 같은 키를 게임에 넘긴다
    s.AreDefaultContextMenusEnabled = false;
    s.AreDevToolsEnabled = false;
    s.IsStatusBarEnabled = false;
    s.IsZoomControlEnabled = false;
    s.IsPinchZoomEnabled = false;
    s.IsSwipeNavigationEnabled = false;
    s.IsGeneralAutofillEnabled = false;
    s.IsPasswordAutosaveEnabled = false;
    w.SetVirtualHostNameToFolderMapping(Program.Host, Program.Game, CoreWebView2HostResourceAccessKind.DenyCors);
    // 이 창에서는 게임만 연다. 다른 주소는 평소 쓰는 브라우저로 넘긴다
    w.NavigationStarting += (q, e) => { if (!Ours(e.Uri)) { e.Cancel = true; Outside(e.Uri); } };
    w.NewWindowRequested += (q, e) => { e.Handled = true; Outside(e.Uri); };
    w.WebMessageReceived += (q, e) => {
      if (!Ours(e.Source)) return;
      string m = e.TryGetWebMessageAsString();
      if (m == "quit") Quit();
      else if (m == "close") BeginInvoke((Action)Close);
      else if (m == "full:1" || m == "full:0") SetFull(m == "full:1");
      if (m == "full?" || m.StartsWith("full:")) w.PostWebMessageAsString(full ? "full:1" : "full:0");
    };
    w.ProcessFailed += (q, e) => { if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) w.Reload(); };
  }
  static bool Ours(string u) { return u.StartsWith("https://" + Program.Host + "/", StringComparison.Ordinal); }
  static void Outside(string u) { if (u.StartsWith("https://", StringComparison.Ordinal)) try { Process.Start(u); } catch { } }

  void SetFull(bool on) {
    if (on == full) return;
    if (on) room = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
    full = on;
    if (on) {
      WindowState = FormWindowState.Normal;
      FormBorderStyle = FormBorderStyle.None;
      Bounds = Screen.FromRectangle(room).Bounds;
    } else {
      FormBorderStyle = FormBorderStyle.Sizable;
      Bounds = room;
    }
  }
  protected override void OnActivated(EventArgs e) { base.OnActivated(e); if (web.Visible) web.Focus(); }
  async void Quit() { leaving = true; await Task.Delay(200); Close(); } // 상대에게 나간다는 말이 갈 틈을 준다
  protected override async void OnFormClosing(FormClosingEventArgs e) {
    base.OnFormClosing(e);
    if (!full) room = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
    try { File.WriteAllText(memo, string.Join(",", new[] { full ? 1 : 0, room.X, room.Y, room.Width, room.Height })); } catch { }
    if (leaving || e.CloseReason != CloseReason.UserClosing || web.CoreWebView2 == null) return;
    e.Cancel = true; // 게임에 먼저 묻는다. 싸우는 중이면 게임이 창을 띄워 다시 묻고, 대답이 없으면 그냥 닫는다
    string ok = null;
    try {
      Task<string> t = web.CoreWebView2.ExecuteScriptAsync("Install.leave()");
      if (await Task.WhenAny(t, Task.Delay(1000)) == t) ok = t.Result;
    } catch { }
    if (ok != "false") Quit();
  }
}

/** 새 버전 받기. 공개 주소의 목록(sw.js)과 견주어 바뀐 파일만 받고, 이름표(해시)가 모두 맞을 때만 바꾼다. 인터넷이 없으면 가진 것으로 연다 */
static class Updater {
  static readonly Regex Line = new Regex(@"^\s*'([\w./\-]+)': '([0-9a-f]{10})',\s*$", RegexOptions.Multiline), Safe = new Regex(@"^(index\.html|manifest\.webmanifest|(js|css|assets)/[\w.\-/]+)$");
  public static Dictionary<string, string> List(string sw) {
    Dictionary<string, string> d = new Dictionary<string, string>();
    foreach (Match m in Line.Matches(sw)) if (Safe.IsMatch(m.Groups[1].Value) && !m.Groups[1].Value.Contains("..")) d[m.Groups[1].Value] = m.Groups[2].Value;
    return d;
  }
  static byte[] Get(string path, int ms) {
    HttpWebRequest q = (HttpWebRequest)WebRequest.Create(Program.Site + path);
    q.Timeout = ms;
    q.ReadWriteTimeout = 10000;
    q.CachePolicy = new System.Net.Cache.RequestCachePolicy(System.Net.Cache.RequestCacheLevel.NoCacheNoStore);
    using (WebResponse r = q.GetResponse()) using (Stream s = r.GetResponseStream()) using (MemoryStream m = new MemoryStream()) { s.CopyTo(m); return m.ToArray(); }
  }
  static string Hash(byte[] b) { using (SHA256 h = SHA256.Create()) return BitConverter.ToString(h.ComputeHash(b), 0, 5).Replace("-", "").ToLowerInvariant(); }
  static string At(string dir, string path) { return Path.Combine(dir, path.Replace('/', '\\')); }

  public static bool Run(Action<string> say) {
    string mine = At(Program.Game, "sw.js"), next = Path.Combine(Program.Dir, "next");
    try {
      ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
      ServicePointManager.DefaultConnectionLimit = 6;
      string sw = Encoding.UTF8.GetString(Get("sw.js", 3500)), old = File.Exists(mine) ? File.ReadAllText(mine) : "";
      if (sw == old) return false;
      Dictionary<string, string> a = List(old), b = List(sw);
      if (!b.ContainsKey("index.html") || b.Count < 50) return false;
      List<KeyValuePair<string, string>> want = b.Where(f => !a.ContainsKey(f.Key) || a[f.Key] != f.Value || !File.Exists(At(Program.Game, f.Key))).ToList();
      if (Directory.Exists(next)) Directory.Delete(next, true);
      int done = 0;
      say("새 버전을 받는 중");
      Parallel.ForEach(want, new ParallelOptions { MaxDegreeOfParallelism = 4 }, f => {
        byte[] c = Get(f.Key + "?v=" + f.Value, 10000);
        if (Hash(c) != f.Value) throw new InvalidDataException(f.Key);
        string t = At(next, f.Key);
        Directory.CreateDirectory(Path.GetDirectoryName(t));
        File.WriteAllBytes(t, c);
        say("새 버전을 받는 중  " + Interlocked.Increment(ref done) * 100 / want.Count + "%");
      });
      foreach (KeyValuePair<string, string> f in want) {
        string t = At(Program.Game, f.Key);
        Directory.CreateDirectory(Path.GetDirectoryName(t));
        File.Copy(At(next, f.Key), t, true);
      }
      File.WriteAllText(mine, sw, new UTF8Encoding(false)); // 목록은 맨 나중에. 도중에 꺼져도 다음에 다시 받는다
      foreach (string f in a.Keys) if (!b.ContainsKey(f)) File.Delete(At(Program.Game, f));
      Directory.Delete(next, true);
      return true;
    } catch { return false; } finally { say(""); }
  }
}

/** 지우기. 설치할 때 넣은 것만 지운다 */
static class Remover {
  const string Key = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\SoulOfShadows";
  public static void Ask() {
    if (MessageBox.Show("Soul of Shadows를 이 컴퓨터에서 지울까요?", Program.Name, MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;
    string t = Path.Combine(Path.GetTempPath(), "SoulOfShadows-remove.exe"); // 켜져 있는 파일은 스스로를 지울 수 없어 사본이 지운다
    File.Copy(Application.ExecutablePath, t, true);
    Process.Start(new ProcessStartInfo(t, "/remove \"" + Program.Dir + "\"") { UseShellExecute = false });
  }
  public static void Run(string dir) {
    string exe = Path.Combine(dir, Program.Name + ".exe");
    if (!File.Exists(exe) || !Directory.Exists(Path.Combine(dir, "game"))) return;
    bool gone = false;
    for (int i = 0; i < 40 && !gone; i++) try { File.Delete(exe); gone = true; } catch { Thread.Sleep(250); }
    if (!gone) { MessageBox.Show("게임이 켜져 있어 지우지 못했습니다. 게임을 끄고 다시 해 주세요.", Program.Name); return; }
    foreach (string d in new[] { "game", "lib", "next" }) try { Directory.Delete(Path.Combine(dir, d), true); } catch { }
    try { // 이 폴더의 게임을 여는 바로 가기만 지운다
      dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
      foreach (Environment.SpecialFolder f in new[] { Environment.SpecialFolder.DesktopDirectory, Environment.SpecialFolder.Programs })
        foreach (string l in Directory.GetFiles(Environment.GetFolderPath(f), Program.Name + "*.lnk"))
          if (string.Equals((string)shell.CreateShortcut(l).TargetPath, exe, StringComparison.OrdinalIgnoreCase)) File.Delete(l);
    } catch { }
    try {
      bool mine;
      using (Microsoft.Win32.RegistryKey k = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(Key)) mine = k != null && string.Equals(k.GetValue("InstallLocation") as string, dir, StringComparison.OrdinalIgnoreCase);
      if (mine) Microsoft.Win32.Registry.CurrentUser.DeleteSubKeyTree(Key, false);
    } catch { }
    string data = Path.Combine(dir, "data");
    if (Directory.Exists(data) && MessageBox.Show("저장한 이름, 설정, 전적도 지울까요?\n다시 설치해서 이어서 하려면 '아니요'를 누르세요.", Program.Name, MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) == DialogResult.Yes) try { Directory.Delete(data, true); } catch { }
    try { Directory.Delete(dir, false); } catch { } // 비었을 때만 지워진다
    MessageBox.Show("Soul of Shadows를 지웠습니다.", Program.Name);
  }
}

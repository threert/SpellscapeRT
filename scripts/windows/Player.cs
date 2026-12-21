// Optional audio output for ThreeRT desktop builds without Web Audio.
// One process launches one local player and exits when that window closes.
// This file targets the .NET Framework compiler included with Windows.
using System;
using System.IO;
using System.Diagnostics;
using System.Collections.Generic;
using System.Globalization;
using System.Windows.Media;
using System.Windows.Threading;

internal static class Player {
    static readonly string Home = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Folder = Path.Combine(Home, "app");
    static readonly string Audio = Path.Combine(Home, "audio");
    static readonly string Log = Path.Combine(Home, "sound.log");
    static readonly Dispatcher Ui = Dispatcher.CurrentDispatcher;
    static readonly Dictionary<string, MediaPlayer> Sounds = new Dictionary<string, MediaPlayer>();
    static MediaPlayer score;
    static bool music;
    static bool effects;
    static bool test;

    static void Report(string message) {
        File.AppendAllText(Log, DateTime.Now.ToString("HH:mm:ss") + " " + message + Environment.NewLine);
    }

    static MediaPlayer Open(string name) {
        var track = new MediaPlayer();
        track.MediaFailed += (s, e) => Report(name + " failed " + e.ErrorException.Message);
        track.MediaOpened += (s, e) => {
            if (name == "Fallen-Orbit" || test) Report(name + " ready");
        };
        track.Open(new Uri(Path.Combine(Audio, name + ".wav")));
        return track;
    }

    static void Initialize() {
        File.WriteAllText(Log, "");
        score = Open("Fallen-Orbit");
        score.Volume = test ? 0 : 0.91;
        score.MediaEnded += (s, e) => {
            score.Position = TimeSpan.Zero;
            if (music) score.Play();
        };
        foreach (var name in File.ReadAllLines(Path.Combine(Audio, "cues.txt"))) {
            if (System.Text.RegularExpressions.Regex.IsMatch(name, "^[a-z]+$")) Sounds[name] = Open(name);
        }
    }

    // Only accept names present in the local score bank. The renderer never
    // supplies a path, command or URL to the companion.
    static void Receive(string line) {
        string[] fields = line.Split('|');
        if (fields.Length != 4) return;
        if (fields[1] == "mix") {
            bool on = fields[2] == "1";
            if (music != on) {
                music = on;
                if (music) score.Play(); else score.Pause();
            }
            effects = fields[3].Trim() == "1";
            if (!effects) foreach (var track in Sounds.Values) track.Stop();
            Report("music " + music + " effects " + effects);
        } else if (fields[1] == "cue" && effects) {
            MediaPlayer track;
            double power;
            if (Sounds.TryGetValue(fields[2], out track) &&
                Double.TryParse(fields[3], NumberStyles.Float, CultureInfo.InvariantCulture, out power)
                && !Double.IsNaN(power)) {
                track.Volume = test ? 0 : Math.Min(1, Math.Max(.18, power));
                track.Position = TimeSpan.Zero;
                track.Play();
            }
        }
    }

    static void Line(string line, TextWriter stream) {
        if (line == null) return;
        stream.WriteLine(line);
        int index = line.IndexOf("SpellscapeSound|", StringComparison.Ordinal);
        if (index >= 0) Ui.BeginInvoke(new Action(() => Receive(line.Substring(index))));
    }

    static int Run() {
        var start = new ProcessStartInfo(Path.Combine(Folder, "threert-hybrid.exe"));
        string scratch = Path.Combine(Home, "scratch");
        Directory.CreateDirectory(scratch);
        start.WorkingDirectory = Folder;
        start.UseShellExecute = false;
        start.RedirectStandardOutput = start.RedirectStandardError = true;
        start.CreateNoWindow = true;
        start.EnvironmentVariables["THREERT_HWRT"] = "1";
        start.EnvironmentVariables["THREERT_RT_UPDATE"] = "all";
        start.EnvironmentVariables["THREERT_STORAGE_DIR"] = scratch;
        start.EnvironmentVariables["THREERT_PIPELINE_CACHE"] = Path.Combine(scratch, "pipelines");
        start.EnvironmentVariables["THREERT_WINDOW_TITLE"] = "SpellscapeRT 1.1 - ThreeRT";
        start.Arguments = "--window --size 1920x1080@1 --timeout 420";
        using (var child = new Process())
        using (var stdout = new StreamWriter(Path.Combine(Home, "game.out")))
        using (var stderr = new StreamWriter(Path.Combine(Home, "game.err"))) {
            stdout.AutoFlush = stderr.AutoFlush = true;
            child.StartInfo = start;
            child.EnableRaisingEvents = true;
            child.OutputDataReceived += (s, e) => Line(e.Data, stdout);
            child.ErrorDataReceived += (s, e) => Line(e.Data, stderr);
            child.Exited += (s, e) => Ui.BeginInvokeShutdown(DispatcherPriority.Background);
            child.Start();
            child.BeginOutputReadLine();
            child.BeginErrorReadLine();
            File.WriteAllText(Path.Combine(Home, "game.pid"), child.Id.ToString());
            Dispatcher.Run();
            child.WaitForExit();
            return child.ExitCode;
        }
    }

    static int TestAudio() {
        // Silent probe of the installed decoder and two independent clocks.
        int result = 1;
        var timer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(80) };
        int ticks = 0;
        timer.Tick += (s, e) => {
            ticks++;
            if (ticks == 6) {
                Receive("SpellscapeSound|mix|1|1");
                Receive("SpellscapeSound|cue|thunder|1.00");
            }
            if (ticks <= 9) return;
            if (score.Position.TotalSeconds > .2 && Sounds["thunder"].Position.TotalSeconds > .2) {
                Report("Two audio streams advancing");
                Receive("SpellscapeSound|mix|0|0");
                result = 0;
            } else if (ticks < 100) return;
            timer.Stop();
            Ui.BeginInvokeShutdown(DispatcherPriority.Background);
        };
        timer.Start();
        Dispatcher.Run();
        return result;
    }

    [STAThread]
    public static int Main(string[] args) {
        try {
            test = args.Length == 1 && args[0] == "--test-audio";
            Initialize();
            return test ? TestAudio() : Run();
        } catch (Exception error) {
            Report(error.ToString());
            return 1;
        } finally {
            if (score != null) score.Close();
            foreach (var sound in Sounds.Values) sound.Close();
        }
    }
}

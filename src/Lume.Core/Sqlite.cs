using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;

namespace Lume.Core;

/// <summary>Acesso mínimo ao SQLite que já vem no Windows (winsqlite3.dll), sem pacotes externos.</summary>
public sealed class Sqlite : IDisposable
{
    private const string Lib = "winsqlite3";
    static Sqlite() => NativeLibrary.SetDllImportResolver(typeof(Sqlite).Assembly, Resolve);

    private static IntPtr Resolve(string name, Assembly asm, DllImportSearchPath? path) =>
        name == Lib && !OperatingSystem.IsWindows() ? NativeLibrary.Load("libsqlite3.so.0") : IntPtr.Zero;

    [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)] private static extern int sqlite3_open(byte[] file, out IntPtr db);
    [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)] private static extern int sqlite3_close(IntPtr db);
    [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)] private static extern int sqlite3_prepare_v2(IntPtr db, byte[] sql, int n, out IntPtr stmt, IntPtr tail);
    [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)] private static extern int sqlite3_bind_text(IntPtr stmt, int i, byte[] v, int n, IntPtr destructor);
    [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)] private static extern int sqlite3_bind_null(IntPtr stmt, int i);
    [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)] private static extern int sqlite3_step(IntPtr stmt);
    [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)] private static extern IntPtr sqlite3_column_text(IntPtr stmt, int i);
    [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)] private static extern int sqlite3_column_bytes(IntPtr stmt, int i);
    [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)] private static extern int sqlite3_column_count(IntPtr stmt);
    [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)] private static extern int sqlite3_finalize(IntPtr stmt);
    [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)] private static extern IntPtr sqlite3_errmsg(IntPtr db);

    private IntPtr _db;
    private static readonly IntPtr Transient = new(-1);
    private static byte[] Z(string s) => Encoding.UTF8.GetBytes(s + "\0");

    public Sqlite(string path)
    {
        if (sqlite3_open(Z(path), out _db) != 0) { var msg = Error(); Dispose(); throw new IOException("Não abriu o banco: " + msg); }
        Exec("PRAGMA busy_timeout=3000");
    }

    private string Error() => Marshal.PtrToStringUTF8(sqlite3_errmsg(_db)) ?? "erro desconhecido";

    public List<string?[]> Query(string sql, params string?[] args)
    {
        if (sqlite3_prepare_v2(_db, Z(sql), -1, out var st, IntPtr.Zero) != 0) throw new IOException(Error());
        try
        {
            for (var i = 0; i < args.Length; i++)
            {
                if (args[i] is { } a) { var b = Encoding.UTF8.GetBytes(a); sqlite3_bind_text(st, i + 1, b.Length == 0 ? [0] : b, b.Length, Transient); }
                else sqlite3_bind_null(st, i + 1);
            }
            var rows = new List<string?[]>();
            while (true)
            {
                var rc = sqlite3_step(st);
                if (rc == 101) return rows; // DONE
                if (rc != 100) throw new IOException(Error());
                var row = new string?[sqlite3_column_count(st)];
                for (var c = 0; c < row.Length; c++)
                {
                    var p = sqlite3_column_text(st, c);
                    row[c] = p == IntPtr.Zero ? null : Marshal.PtrToStringUTF8(p, sqlite3_column_bytes(st, c));
                }
                rows.Add(row);
            }
        }
        finally { sqlite3_finalize(st); }
    }

    public void Exec(string sql, params string?[] args) => Query(sql, args);

    public void Transaction(Action body)
    {
        Exec("BEGIN IMMEDIATE");
        try { body(); Exec("COMMIT"); }
        catch { Exec("ROLLBACK"); throw; }
    }

    public void Dispose()
    {
        if (_db != IntPtr.Zero) { sqlite3_close(_db); _db = IntPtr.Zero; }
    }
}

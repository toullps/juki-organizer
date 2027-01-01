namespace Lume.Core;

public sealed record FileRow(string FullName, bool Folder, long? Bytes, DateTime Modified)
{
    public string Name => Path.GetFileName(FullName);
    public string Kind => Folder ? "Pasta" : Path.GetExtension(Name).TrimStart('.') is { Length: > 0 } ext
        ? ext.ToUpperInvariant() : "Arquivo";
    public string Glyph => Folder ? "\uE8B7" : Kind switch
    {
        "JPG" or "JPEG" or "WEBP" or "GIF" or "HEIC" or "BMP" or "PNG" => "\uEB9F",
        "MP3" or "FLAC" or "WAV" or "M4A" => "\uE8D6",
        "MP4" or "MOV" or "AVI" or "MKV" => "\uE714",
        "ZIP" or "RAR" or "7Z" => "\uF012",
        "PDF" => "\uEA90",
        _ => "\uE7C3"
    };
    public string Size => Bytes is not long n ? "" : n < 1024 ? $"{n} B" :
        n < 1048576 ? $"{n / 1024d:N1} KB" : $"{n / 1048576d:N1} MB";
}

public static class FilesLayout
{
    // Reservar a barra mesmo quando oculta evita mudar de coluna ao rolar.
    public static double TileWidth(double paneWidth, double scrollbar)
    {
        var available = Math.Max(86, paneWidth - scrollbar - 6);
        var columns = Math.Max(1, Math.Floor(available / 106));
        return Math.Floor(available / columns) - 8; // margens e preenchimento
    }
}

public sealed record FolderVisit(string Path, string? Selection = null, double Offset = 0);

/// <summary>O histórico só muda quando a leitura mais recente termina com sucesso.</summary>
public sealed class FilesNavigation(Func<string, CancellationToken, Task<List<FileRow>>> read)
{
    private readonly Stack<FolderVisit> _back = new(), _forward = new();
    private CancellationTokenSource? _reading;
    public FolderVisit? Current { get; private set; }
    public bool CanBack => _back.Count != 0;
    public bool CanForward => _forward.Count != 0;
    public List<FileRow> Rows { get; private set; } = [];
    public string? Error { get; private set; }

    public void Remember(string? selection, double offset)
    {
        if (Current != null) Current = Current with { Selection = selection, Offset = offset };
    }

    public void Cancel()
    {
        var previous = _reading;
        _reading = null;
        previous?.Cancel();
    }

    public async Task<bool> Navigate(string? path, int direction = 0)
    {
        Cancel();
        using var request = new CancellationTokenSource();
        _reading = request;
        Error = null;
        try
        {
            var source = direction < 0 ? _back : _forward;
            if (direction != 0 && source.Count == 0) return false;
            var visit = direction != 0 ? source.Peek() : new FolderVisit(Normalize(path));
            var rows = await read(visit.Path, request.Token);
            if (_reading != request) return false;
            if (direction != 0)
            {
                source.Pop();
                (direction < 0 ? _forward : _back).Push(Current!);
            }
            else if (Current != null)
            {
                if (StringComparer.OrdinalIgnoreCase.Equals(Current.Path, visit.Path)) visit = Current;
                else { _back.Push(Current); _forward.Clear(); }
            }
            Current = visit;
            Rows = rows;
            return true;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException
            or NotSupportedException or OperationCanceledException or System.Security.SecurityException)
        {
            if (_reading == request) Error = ex switch
            {
                UnauthorizedAccessException or System.Security.SecurityException => "Sem permissão para ler esta pasta.",
                DriveNotFoundException => "Unidade desconectada ou indisponível.",
                DirectoryNotFoundException => "Pasta não encontrada ou unidade desconectada.",
                ArgumentException or NotSupportedException => "Informe um caminho completo de pasta.",
                _ => "Não foi possível ler a pasta. Verifique a unidade e tente novamente."
            };
            return false;
        }
        finally { if (_reading == request) _reading = null; }
    }

    private static string Normalize(string? path)
    {
        path = path?.Trim().Trim('"');
        if (string.IsNullOrEmpty(path) || !Path.IsPathFullyQualified(path) ||
            path.StartsWith(@"\\.\") || path.StartsWith(@"\\?\")) throw new ArgumentException();
        return Path.TrimEndingDirectorySeparator(Path.GetFullPath(path));
    }
}

using Lume.Core;

namespace Lume.Desktop.Services;

internal static class FolderReader
{
    public static Task<List<FileRow>> Read(string path, CancellationToken token) => Task.Run(() =>
    {
        var rows = new List<FileRow>();
        var options = new EnumerationOptions { IgnoreInaccessible = false, RecurseSubdirectories = false };
        foreach (var batch in new DirectoryInfo(path).EnumerateFileSystemInfos("*", options).Chunk(128))
        {
            token.ThrowIfCancellationRequested();
            foreach (var item in batch)
            {
                try
                {
                    rows.Add(new(item.FullName, item is DirectoryInfo, (item as FileInfo)?.Length, item.LastWriteTime));
                }
                catch (FileNotFoundException) { } // removido durante a leitura
            }
        }
        token.ThrowIfCancellationRequested();
        rows.Sort((a, b) => a.Folder == b.Folder
            ? StringComparer.CurrentCultureIgnoreCase.Compare(a.Name, b.Name) : b.Folder.CompareTo(a.Folder));
        return rows;
    }, token);
}

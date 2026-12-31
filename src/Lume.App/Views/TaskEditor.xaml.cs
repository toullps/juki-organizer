using System.Globalization;
using System.Windows;
using Lume.Core;

namespace Lume.Desktop.Views;

public partial class TaskEditor : Window
{
    private readonly TaskService _tasks;
    private readonly TaskItem? _item;

    public TaskEditor(TaskService tasks, TaskItem? item, string? title)
    {
        InitializeComponent();
        (_tasks, _item) = (tasks, item);
        TitleBox.Text = item?.Title ?? title ?? "";
        var date = item is null ? tasks.Today : item.Date;
        DateBox.Text = date is { } d ? Dates.Short(d) : "";
        TimeBox.Text = item?.Time ?? "";
        NotesBox.Text = item?.Notes ?? "";
        (item?.Priority switch { "baixa" => P1, "media" => P2, "alta" => P3, _ => P0 }).IsChecked = true;
        RepeatArea.Visibility = item is null ? Visibility.Visible : Visibility.Collapsed;
        Loaded += (_, _) => { TitleBox.Focus(); if (Content is FrameworkElement body) Interop.Motion.Appear(body); };
    }

    private void Save(object sender, RoutedEventArgs e)
    {
        var title = TitleBox.Text.Trim();
        if (title.Length == 0) { Error.Text = "Escreva um título."; return; }
        DateOnly? date = null;
        if (DateBox.Text.Trim().Length > 0)
        {
            if (!DateOnly.TryParseExact(DateBox.Text.Trim(), "d/M/yyyy", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d))
            { Error.Text = "Data inválida. Use DD/MM/AAAA."; return; }
            date = d;
        }
        string? time = null;
        if (TimeBox.Text.Trim().Length > 0)
        {
            if (!TimeOnly.TryParseExact(TimeBox.Text.Trim(), "H:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var t))
            { Error.Text = "Hora inválida. Use HH:mm."; return; }
            time = t.ToString("HH:mm", CultureInfo.InvariantCulture);
        }
        var priority = P1.IsChecked == true ? "baixa" : P2.IsChecked == true ? "media" : P3.IsChecked == true ? "alta" : null;
        var notes = NotesBox.Text.Trim().Length == 0 ? null : NotesBox.Text;

        if (_item is null)
        {
            var before = _tasks.All().Select(x => x.Key).ToHashSet();
            var repeat = new[] { R1, R2, R3, R4, R5 }.FirstOrDefault(r => r.IsChecked == true)?.Tag as string;
            if (repeat is not null && date is null) { Error.Text = "Para repetir, escolha a data de início."; return; }
            _tasks.Add(title, date, repeat);
            var created = _tasks.All().FirstOrDefault(x => !before.Contains(x.Key));
            if (created is not null && (time ?? priority ?? notes) is not null) _tasks.Edit(created, title, date, time, priority, notes);
        }
        else _tasks.Edit(_item, title, date, time, priority, notes);
        DialogResult = true;
    }
}

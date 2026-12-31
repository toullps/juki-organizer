using System.Windows;
using System.Windows.Input;
using System.Windows.Threading;
using Lume.Core;

namespace Lume.Desktop.ViewModels;

public sealed class TaskRow(TaskItem item, TaskService tasks, TodayViewModel owner, bool showDate, IReadOnlyList<TaskItem> list)
{
    public TaskItem Item => item;
    public string Title => item.Title;
    public bool Done => item.Done;
    public string Meta
    {
        get
        {
            var parts = new List<string>();
            if (showDate && item.Date is { } d) parts.Add(Dates.Relative(d, tasks.Today));
            if (item.Time is not null) parts.Add(item.Time);
            if (item.Recurring) parts.Add("rotina");
            if (tasks.Overlay.Pinned.Contains(item.Key)) parts.Add("fixada");
            if (item.Priority == "alta") parts.Add("prioridade alta");
            return string.Join(" · ", parts);
        }
    }
    public Visibility MetaVisibility => Meta.Length > 0 ? Visibility.Visible : Visibility.Collapsed;
    public TextDecorationCollection? Decoration => item.Done ? TextDecorations.Strikethrough : null;
    public string CheckGlyph => item.Done ? "\uE73E" : "";
    public string CheckName => (item.Done ? "Reabrir " : "Concluir ") + item.Title;
    public string TomorrowName => "Adiar para amanhã: " + item.Title;
    public string PinLabel => tasks.Overlay.Pinned.Contains(item.Key) ? "Desafixar" : "Fixar";

    public ICommand Toggle => new Command(() => { tasks.SetDone(item, !item.Done); if (!item.Done) owner.OfferUndo("Concluída", () => tasks.SetDone(item, false)); });
    public ICommand Tomorrow => new Command(() => MoveTo(tasks.Today.AddDays(1), "Adiada para amanhã"));
    public ICommand ForToday => new Command(() => MoveTo(tasks.Today, "Movida para hoje"));
    public ICommand NoDate => new Command(() => { if (item.Recurring) owner.OfferUndo("Uma rotina precisa de data", null); else MoveTo(null, "Data removida"); });
    public ICommand Pin => new Command(() => tasks.TogglePin(item));
    public ICommand Up => new Command(() => tasks.Reorder(list, item, -1));
    public ICommand Down => new Command(() => tasks.Reorder(list, item, 1));
    public ICommand Details => new Command(() => owner.Edit(item));
    public ICommand Archive => new Command(() => { tasks.Archive(item, true); owner.OfferUndo(item.Recurring ? "Rotina arquivada" : "Arquivada", () => tasks.Archive(item, false)); });

    private void MoveTo(DateOnly? date, string message)
    {
        var old = item.Date;
        tasks.Move(item, date);
        owner.OfferUndo(message, () => tasks.Move(item, old));
    }
}

public enum ListFilter { Hoje, Proximas, SemData, Concluidas }

/// <summary>Usado pelo widget Hoje (3 itens) e pela lista completa do painel.</summary>
public sealed class TodayViewModel : ViewModel, IDisposable
{
    private readonly TaskService _tasks;
    private readonly bool _compact;
    private readonly DispatcherTimer _undoTimer = new() { Interval = TimeSpan.FromSeconds(7) };
    private Action? _undo;
    private Action? _seeAll;

    public Action<TaskItem?, string?> EditRequested { get; set; } = (_, _) => { };
    public Action SeeAllRequested { set => _seeAll = value; }

    public TodayViewModel(TaskService tasks, bool compact)
    {
        _tasks = tasks;
        _compact = compact;
        _undoTimer.Tick += (_, _) => ClearUndo();
        _tasks.Changed += Refresh;
        _tasks.Juki.Changed += OnJuki;
        Refresh();
    }

    private void OnJuki() => Application.Current?.Dispatcher.BeginInvoke(Refresh);

    public IReadOnlyList<TaskRow> Rows { get; private set; } = [];
    public IReadOnlyList<TaskRow> OverdueRows { get; private set; } = [];
    public Visibility OverdueVisibility => OverdueRows.Count > 0 && Filter == ListFilter.Hoje ? Visibility.Visible : Visibility.Collapsed;
    public string OverdueHeader => $"Anteriores ({OverdueRows.Count})";
    public int Hidden { get; private set; }
    public string MoreText => $"Ver mais {Hidden}";
    public Visibility MoreVisibility => Hidden > 0 ? Visibility.Visible : Visibility.Collapsed;
    public Visibility EmptyVisibility => !_compact && Rows.Count == 0 ? Visibility.Visible : Visibility.Collapsed;

    private ListFilter _filter = ListFilter.Hoje;
    public ListFilter Filter { get => _filter; set { _filter = value; Refresh(); } }
    public ICommand Show => new Command(p => Filter = Enum.Parse<ListFilter>((string)p!));

    private string _newTitle = "";
    public string NewTitle { get => _newTitle; set { if (Set(ref _newTitle, value)) Raise(nameof(PlaceholderVisibility)); } }
    public Visibility PlaceholderVisibility => NewTitle.Length == 0 ? Visibility.Visible : Visibility.Collapsed;
    public ICommand Add => new Command(() =>
    {
        if (string.IsNullOrWhiteSpace(NewTitle)) return;
        _tasks.Add(NewTitle, Filter == ListFilter.SemData ? null : Filter == ListFilter.Proximas ? _tasks.Today.AddDays(1) : _tasks.Today);
        NewTitle = "";
    });
    public ICommand AddDetailed => new Command(() => { EditRequested(null, NewTitle); });
    public ICommand SeeAll => new Command(() => _seeAll?.Invoke());
    public void Edit(TaskItem item) => EditRequested(item, null);

    public string UndoText { get; private set; } = "";
    public Visibility UndoVisibility => UndoText.Length > 0 ? Visibility.Visible : Visibility.Collapsed;
    public Visibility UndoButtonVisibility => _undo is null ? Visibility.Collapsed : Visibility.Visible;
    public ICommand Undo => new Command(() => { var u = _undo; ClearUndo(); u?.Invoke(); });
    public void OfferUndo(string text, Action? undo)
    {
        (UndoText, _undo) = (text, undo);
        _undoTimer.Stop(); _undoTimer.Start();
        RaiseAll();
    }
    private void ClearUndo() { _undoTimer.Stop(); (UndoText, _undo) = ("", null); RaiseAll(); }

    public string SyncText => _tasks.Juki.Connected && _tasks.Juki.Status is JukiStatus.Offline or JukiStatus.NeedsLogin or JukiStatus.Error
        ? "Juki: " + _tasks.Juki.Message : "";
    public Visibility SyncVisibility => SyncText.Length > 5 ? Visibility.Visible : Visibility.Collapsed;

    public void Refresh()
    {
        var all = _tasks.All();
        var o = _tasks.Overlay;
        var today = _tasks.Today;
        List<TaskItem> items = Filter switch
        {
            ListFilter.Proximas => TaskQueries.Upcoming(all, today, o),
            ListFilter.SemData => TaskQueries.NoDate(all, o),
            ListFilter.Concluidas => TaskQueries.Completed(all).Take(200).ToList(),
            _ => TaskQueries.Today(all, today, o),
        };
        var shown = _compact ? items.Take(3).ToList() : items;
        Hidden = items.Count - shown.Count;
        Rows = shown.Select(i => new TaskRow(i, _tasks, this, Filter != ListFilter.Hoje, items)).ToList();
        var overdue = TaskQueries.Overdue(all, today, o);
        OverdueRows = overdue.Select(i => new TaskRow(i, _tasks, this, true, overdue)).ToList();
        RaiseAll();
    }

    public void Dispose()
    {
        _undoTimer.Stop();
        _tasks.Changed -= Refresh;
        _tasks.Juki.Changed -= OnJuki;
    }
}

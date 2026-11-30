using System;
using System.Threading.Tasks;
using Avalonia.Threading;
using WhaleGenie.Bridge;

namespace WhaleGenie.Web;

/// <summary>
/// The workbench page carries the look picker as an in-page modal. This presenter only brings the
/// window forward after the capture has been taken; it never creates a second WebView.
/// </summary>
internal sealed class WorkbenchLookPickPresenter(Func<WorkbenchWindowHost?> workbench)
    : ILookPickPresenter
{
    public async Task ShowAsync()
        => await Dispatcher.UIThread.InvokeAsync(() => workbench()?.Show());

    public Task HideAsync() => Task.CompletedTask;
}

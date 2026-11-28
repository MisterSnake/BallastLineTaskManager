using BallastLine.Application.Abstractions.Tasks;
using BallastLine.Application.Common;
using BallastLine.Domain.Tasks;
using MediatR;

namespace BallastLine.Application.Tasks.List;

public sealed class ListTasksQueryHandler(ITaskReader tasks)
    : IRequestHandler<ListTasksQuery, PagedResult<TaskDto>>
{
    public Task<PagedResult<TaskDto>> Handle(ListTasksQuery request, CancellationToken cancellationToken)
    {
        // The validator has already rejected anything that is not a status name.
        TaskItemStatus? status = request.Status is null ? null : Enum.Parse<TaskItemStatus>(request.Status);

        return tasks.ListAsync(request.OwnerId, status, request.Page, request.PageSize, cancellationToken);
    }
}

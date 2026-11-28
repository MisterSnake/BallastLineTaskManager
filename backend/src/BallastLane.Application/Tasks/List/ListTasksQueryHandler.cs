using BallastLane.Application.Abstractions.Tasks;
using BallastLane.Application.Common;
using BallastLane.Domain.Tasks;
using MediatR;

namespace BallastLane.Application.Tasks.List;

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

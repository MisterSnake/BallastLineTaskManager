using BallastLane.Application.Abstractions.Tasks;
using MediatR;

namespace BallastLane.Application.Tasks.Delete;

public sealed record DeleteTaskCommand(Guid OwnerId, Guid Id) : IRequest;

public sealed class DeleteTaskCommandHandler(ITaskRepository tasks) : IRequestHandler<DeleteTaskCommand>
{
    public async Task Handle(DeleteTaskCommand request, CancellationToken cancellationToken)
    {
        if (!await tasks.DeleteAsync(request.Id, request.OwnerId, cancellationToken))
        {
            throw new TaskNotFoundException();
        }
    }
}

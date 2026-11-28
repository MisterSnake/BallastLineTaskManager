using BallastLine.Domain.Tasks;

namespace BallastLine.Application.Tasks;

/// <summary>The values a client may set on a task. They are nullable because a request can omit them.</summary>
public interface ITaskInput
{
    string? Title { get; }

    string? Description { get; }

    TaskItemStatus? Status { get; }

    DateOnly? DueDate { get; }
}

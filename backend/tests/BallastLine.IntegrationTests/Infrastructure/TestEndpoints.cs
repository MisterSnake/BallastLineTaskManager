using FluentValidation;
using MediatR;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;

namespace BallastLine.IntegrationTests.Infrastructure;

/// <summary>
/// Endpoints that exist only in the test host. They go through the real pipeline (MediatR, behaviors and
/// exception handlers); only the route registration is test-specific.
/// </summary>
public static class TestEndpoints
{
    public const string ValidatedRoute = "/__test/validated";
    public const string JsonRoute = "/__test/json";
    public const string ThrowRoute = "/__test/throw";

    public const string ExceptionMessage = "Secret internal detail: db-password-123";

    public static void AddTestEndpoints(this IServiceCollection services, TestRequestRecorder recorder)
    {
        services.AddSingleton(recorder);
        services.AddMediatR(configuration => configuration.RegisterServicesFromAssemblyContaining<TestCommand>());
        services.AddScoped<IValidator<TestCommand>, TestCommandValidator>();
        services.AddSingleton<IStartupFilter, StartupFilter>();
    }

    private sealed class StartupFilter : IStartupFilter
    {
        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
        {
            // The application pipeline runs first, so its error handling wraps these endpoints.
            next(app);
            app.UseRouting();
            app.UseEndpoints(Map);
        };

        private static void Map(IEndpointRouteBuilder endpoints)
        {
            endpoints.MapPost(ValidatedRoute, async (TestCommand command, ISender sender, CancellationToken ct) =>
            {
                await sender.Send(command, ct);
                return Results.NoContent();
            });
            endpoints.MapPost(JsonRoute, (TestBody body) => Results.Ok(body));
            endpoints.MapGet(ThrowRoute, IResult () => throw new InvalidOperationException(ExceptionMessage));
        }
    }
}

public sealed record TestBody(string? Value);

public sealed record TestCommand(string? Name, int Quantity) : IRequest;

public sealed class TestCommandValidator : AbstractValidator<TestCommand>
{
    public TestCommandValidator()
    {
        RuleFor(command => command.Name).NotEmpty();
        RuleFor(command => command.Quantity).GreaterThan(0);
    }
}

public sealed class TestCommandHandler(TestRequestRecorder recorder) : IRequestHandler<TestCommand>
{
    public Task Handle(TestCommand request, CancellationToken cancellationToken)
    {
        recorder.Record(request);
        return Task.CompletedTask;
    }
}

/// <summary>Records the commands that reached the handler.</summary>
public sealed class TestRequestRecorder
{
    private readonly List<TestCommand> _handled = [];

    public IReadOnlyList<TestCommand> Handled => _handled;

    public void Record(TestCommand command) => _handled.Add(command);
}

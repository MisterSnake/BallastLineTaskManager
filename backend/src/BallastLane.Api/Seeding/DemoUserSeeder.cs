using System.Data.Common;
using BallastLane.Application.Users.Register;
using MediatR;
using Microsoft.Extensions.Options;
using Npgsql;

namespace BallastLane.Api.Seeding;

public sealed class DemoUserOptions
{
    public const string SectionName = "Seed:DemoUser";

    public bool Enabled { get; set; }

    public string Email { get; set; } = "";

    public string DisplayName { get; set; } = "";

    public string Password { get; set; } = "";
}

/// <summary>
/// Makes sure at startup that the demo account exists. It registers it like any other account, so it gets the
/// same validation and hashing. Registration ignores an existing email, which makes this safe to repeat and
/// unable to overwrite anything. EF Core seed data is not used because the hash is salted and peppered at run
/// time, so it cannot be a fixed value in a migration.
/// </summary>
public sealed partial class DemoUserSeeder(
    IServiceScopeFactory scopeFactory,
    IOptions<DemoUserOptions> options,
    ILogger<DemoUserSeeder> logger)
    : IHostedService
{
    public async Task StartAsync(CancellationToken cancellationToken)
    {
        var demoUser = options.Value;

        if (!demoUser.Enabled)
        {
            return;
        }

        await using var scope = scopeFactory.CreateAsyncScope();

        try
        {
            await scope.ServiceProvider.GetRequiredService<ISender>().Send(
                new RegisterUserCommand(demoUser.Email, demoUser.DisplayName, demoUser.Password),
                cancellationToken);
        }
        // Only database problems are tolerated: the API starts without a database and reports it through
        // /health. Anything else, such as demo credentials that fail validation, stops startup.
        catch (Exception exception) when (FindDatabaseError(exception) is { } databaseError)
        {
            if (databaseError is PostgresException { SqlState: PostgresErrorCodes.UndefinedTable })
            {
                LogTableMissing();
            }
            else
            {
                LogDatabaseError(exception);
            }
        }
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;

    // EF Core wraps the driver's exception, sometimes more than once.
    private static DbException? FindDatabaseError(Exception? exception) =>
        exception switch
        {
            null => null,
            DbException databaseError => databaseError,
            _ => FindDatabaseError(exception.InnerException),
        };

    [LoggerMessage(
        Level = LogLevel.Error,
        Message = "Could not seed the demo user because the users table does not exist. Apply the database "
            + "migrations as described under 'Database migrations' in the README, then restart the API.")]
    private partial void LogTableMissing();

    [LoggerMessage(
        Level = LogLevel.Error,
        Message = "Could not seed the demo user because of a database error. Check that the database is running "
            + "(see the README), then restart the API.")]
    private partial void LogDatabaseError(Exception exception);
}

public static class DemoUserSeedingExtensions
{
    public static IServiceCollection AddDemoUserSeeding(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.AddOptions<DemoUserOptions>().Bind(configuration.GetSection(DemoUserOptions.SectionName));
        services.AddHostedService<DemoUserSeeder>();

        return services;
    }
}

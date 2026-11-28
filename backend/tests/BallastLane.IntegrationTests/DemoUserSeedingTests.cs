using System.Net;
using BallastLane.Infrastructure.Persistence;
using BallastLane.IntegrationTests.Infrastructure;
using Dapper;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace BallastLane.IntegrationTests;

public class DemoUserSeedingTests(PostgresContainerFixture postgres)
{
    private static CancellationToken CancellationToken => TestContext.Current.CancellationToken;

    [Fact]
    public async Task On_an_empty_database_the_demo_user_can_log_in_with_the_configured_credentials()
    {
        var database = await CreateDatabaseAsync(migrate: true);
        await using var factory = SeedingFactory(database);
        using var client = factory.CreateClient();
        // The values committed in appsettings.Development.json, which the README documents.
        var configuration = factory.Services.GetRequiredService<IConfiguration>();
        var email = configuration["Seed:DemoUser:Email"].ShouldNotBeNull();

        var response = await client.LoginAsync(email, configuration["Seed:DemoUser:Password"].ShouldNotBeNull());

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var stored = (await AllUsersAsync(database)).ShouldHaveSingleItem();
        stored.Email.ShouldBe(email);
        stored.DisplayName.ShouldBe(configuration["Seed:DemoUser:DisplayName"]);
        stored.PasswordHash.ShouldStartWith("$argon2id$v=19$m=19456,t=2,p=1$");
    }

    [Fact]
    public async Task Restarting_creates_no_duplicate_and_leaves_the_account_unchanged()
    {
        var database = await CreateDatabaseAsync(migrate: true);
        await StartAndStopAsync(database);
        var first = (await AllUsersAsync(database)).ShouldHaveSingleItem();

        await StartAndStopAsync(database);

        (await AllUsersAsync(database)).ShouldHaveSingleItem().ShouldBe(first);
    }

    [Fact]
    public async Task An_existing_account_with_the_demo_email_is_not_overwritten()
    {
        var database = await CreateDatabaseAsync(migrate: true);
        await StartAndStopAsync(database, ("Seed:DemoUser:Password", "the-original-password"));
        var original = (await AllUsersAsync(database)).ShouldHaveSingleItem();

        await StartAndStopAsync(
            database,
            ("Seed:DemoUser:Password", "a-different-password"),
            ("Seed:DemoUser:DisplayName", "Someone Else"));

        (await AllUsersAsync(database)).ShouldHaveSingleItem().ShouldBe(original);
    }

    [Fact]
    public async Task Nothing_is_seeded_when_seeding_is_disabled()
    {
        var database = await CreateDatabaseAsync(migrate: true);

        await StartAndStopAsync(database, ("Seed:DemoUser:Enabled", "false"));

        (await AllUsersAsync(database)).ShouldBeEmpty();
    }

    [Fact]
    public async Task Invalid_demo_credentials_fail_startup()
    {
        var database = await CreateDatabaseAsync(migrate: true);

        var exception = await Should.ThrowAsync<Exception>(
            () => StartAndStopAsync(database, ("Seed:DemoUser:Password", "short")));

        exception.ToString().ShouldContain("Password must be between");
    }

    [Fact]
    public async Task A_missing_table_is_logged_with_what_to_do_and_the_api_still_starts()
    {
        var database = await CreateDatabaseAsync(migrate: false);
        var logs = new RecordingLoggerProvider();
        await using var factory = SeedingFactory(database, logs);
        using var client = factory.CreateClient();

        var health = await client.GetAsync("/health", CancellationToken);

        health.StatusCode.ShouldBe(HttpStatusCode.OK);
        var entry = logs.Entries.ShouldHaveSingleItemMatching("demo user");
        entry.Level.ShouldBe(LogLevel.Error);
        entry.Message.ShouldContain("migrations");
        entry.Message.ShouldContain("README");
    }

    // The API has always started without a database and reported it through /health.
    [Fact]
    public async Task An_unreachable_database_is_logged_and_the_api_still_starts()
    {
        var logs = new RecordingLoggerProvider();
        await using var factory = SeedingFactory(
            "Host=127.0.0.1;Port=1;Database=none;Username=none;Password=none;Timeout=3", logs);
        using var client = factory.CreateClient();

        var health = await client.GetAsync("/health", CancellationToken);

        health.StatusCode.ShouldBe(HttpStatusCode.ServiceUnavailable);
        logs.Entries.ShouldHaveSingleItemMatching("demo user").Level.ShouldBe(LogLevel.Error);
    }

    private async Task StartAndStopAsync(string database, params (string Key, string Value)[] settings)
    {
        await using var factory = SeedingFactory(database, null, settings);
        using var client = factory.CreateClient();
    }

    private static WebApplicationFactory<Program> SeedingFactory(
        string connectionString,
        RecordingLoggerProvider? logs = null,
        params (string Key, string Value)[] settings) =>
        new ApiFactory(connectionString).WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Seed:DemoUser:Enabled", "true");

            foreach (var (key, value) in settings)
            {
                builder.UseSetting(key, value);
            }

            if (logs is not null)
            {
                builder.ConfigureTestServices(services => services.AddSingleton<ILoggerProvider>(logs));
            }
        });

    /// <summary>A database of its own in the shared container, so that a test can start from nothing.</summary>
    private async Task<string> CreateDatabaseAsync(bool migrate)
    {
        var name = $"seeding_{Guid.NewGuid():N}";
        await using (var connection = new NpgsqlConnection(postgres.ConnectionString))
        {
            await connection.ExecuteAsync(new CommandDefinition(
                $"CREATE DATABASE {name}", cancellationToken: CancellationToken));
        }

        var connectionString = new NpgsqlConnectionStringBuilder(postgres.ConnectionString) { Database = name }
            .ConnectionString;

        if (migrate)
        {
            var options = new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connectionString).Options;
            await using var context = new AppDbContext(options);
            await context.Database.MigrateAsync(CancellationToken);
        }

        return connectionString;
    }

    private static async Task<StoredUser[]> AllUsersAsync(string connectionString)
    {
        await using var connection = new NpgsqlConnection(connectionString);
        var emails = await connection.QueryAsync<string>(new CommandDefinition(
            "SELECT email FROM users", cancellationToken: CancellationToken));
        var users = new List<StoredUser>();

        foreach (var email in emails)
        {
            users.AddRange(await AuthApi.StoredUsersAsync(connectionString, email));
        }

        return users.ToArray();
    }
}

internal static class LogEntryAssertions
{
    public static RecordingLoggerProvider.LogEntry ShouldHaveSingleItemMatching(
        this IEnumerable<RecordingLoggerProvider.LogEntry> entries, string text) =>
        entries.Where(entry => entry.Message.Contains(text, StringComparison.OrdinalIgnoreCase))
            .ShouldHaveSingleItem();
}

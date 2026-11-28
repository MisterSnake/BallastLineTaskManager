using BallastLine.Infrastructure.Persistence;
using BallastLine.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Testcontainers.PostgreSql;

[assembly: AssemblyFixture(typeof(PostgresContainerFixture))]

namespace BallastLine.IntegrationTests.Infrastructure;

/// <summary>
/// Starts one PostgreSQL container that is shared by every integration test in the run, and builds its schema
/// with the real EF Core migration chain.
/// </summary>
public sealed class PostgresContainerFixture : IAsyncLifetime
{
    /// <summary>Must match the image used in docker-compose.yml.</summary>
    private const string Image = "postgres:19-alpine";

    private readonly PostgreSqlContainer _container = new PostgreSqlBuilder(Image).Build();

    public string ConnectionString => _container.GetConnectionString();

    public async ValueTask InitializeAsync()
    {
        await _container.StartAsync();

        var options = new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(ConnectionString).Options;
        await using var context = new AppDbContext(options);
        await context.Database.MigrateAsync();
    }

    public ValueTask DisposeAsync() => _container.DisposeAsync();
}

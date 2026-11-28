using BallastLine.Application.Abstractions.Data;
using BallastLine.Infrastructure.Health;
using BallastLine.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace BallastLine.Infrastructure;

public static class DependencyInjection
{
    private const string ConnectionStringName = "Default";

    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        // One data source shared by EF Core and Dapper. The connection string is read when the data source
        // is first resolved, so that configuration sources added later (environment, tests) are honored.
        services.AddSingleton(_ => NpgsqlDataSource.Create(
            configuration.GetConnectionString(ConnectionStringName) is { Length: > 0 } connectionString
                ? connectionString
                : throw new InvalidOperationException(
                    $"The connection string 'ConnectionStrings:{ConnectionStringName}' is not configured.")));

        services.AddDbContext<AppDbContext>((provider, options) =>
            options.UseNpgsql(provider.GetRequiredService<NpgsqlDataSource>()));

        services.AddSingleton<IDbConnectionFactory, NpgsqlConnectionFactory>();

        services.AddHealthChecks().AddCheck<DatabaseHealthCheck>("database");

        return services;
    }
}

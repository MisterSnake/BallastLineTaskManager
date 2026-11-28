using System.Data.Common;
using BallastLine.Application.Abstractions.Data;
using Npgsql;

namespace BallastLine.Infrastructure.Persistence;

internal sealed class NpgsqlConnectionFactory(NpgsqlDataSource dataSource) : IDbConnectionFactory
{
    public async Task<DbConnection> OpenConnectionAsync(CancellationToken cancellationToken = default) =>
        await dataSource.OpenConnectionAsync(cancellationToken);
}

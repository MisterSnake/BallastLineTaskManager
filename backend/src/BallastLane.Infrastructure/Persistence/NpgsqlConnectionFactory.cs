using System.Data.Common;
using BallastLane.Application.Abstractions.Data;
using Npgsql;

namespace BallastLane.Infrastructure.Persistence;

internal sealed class NpgsqlConnectionFactory(NpgsqlDataSource dataSource) : IDbConnectionFactory
{
    public async Task<DbConnection> OpenConnectionAsync(CancellationToken cancellationToken = default) =>
        await dataSource.OpenConnectionAsync(cancellationToken);
}

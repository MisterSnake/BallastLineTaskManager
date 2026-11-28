using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace BallastLine.IntegrationTests.Infrastructure;

/// <summary>Hosts the real API in memory against the given database, plus the test-only endpoints.</summary>
public sealed class ApiFactory(string connectionString, string environment = "Development")
    : WebApplicationFactory<Program>
{
    public TestRequestRecorder Recorder { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(environment);
        builder.UseSetting("ConnectionStrings:Default", connectionString);
        builder.ConfigureTestServices(services => services.AddTestEndpoints(Recorder));
    }
}

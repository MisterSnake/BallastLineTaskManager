using System.Text.Json.Serialization;
using BallastLane.Api.Authentication;
using BallastLane.Api.Endpoints;
using BallastLane.Api.ErrorHandling;
using BallastLane.Api.Health;
using BallastLane.Api.RateLimiting;
using BallastLane.Api.RequestLimits;
using BallastLane.Api.Seeding;
using BallastLane.Api.Transport;
using BallastLane.Application;
using BallastLane.Infrastructure;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddApplication(builder.Configuration);
builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddErrorHandling();
builder.Services.AddTokenAuthentication();
builder.Services.AddAuthRateLimiting(builder.Configuration);
builder.Services.AddTrustedProxies(builder.Configuration);
builder.Services.AddDemoUserSeeding(builder.Configuration);
// Enums travel as their names. Numbers are refused, so that only the documented values are accepted.
builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter(allowIntegerValues: false)));

var app = builder.Build();

app.UseTransportSecurity();
app.UseErrorHandling();
// Before authentication and the endpoints, so a rejected request costs no token validation or hashing.
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.UseMiddleware<RequestBodySizeLimitMiddleware>();

app.MapHealthChecks("/health", new HealthCheckOptions { ResponseWriter = HealthResponseWriter.WriteAsync })
    .AllowAnonymous();
app.MapAuthEndpoints();
app.MapTaskEndpoints();

app.Run();

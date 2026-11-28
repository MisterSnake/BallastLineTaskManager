using BallastLine.Api.ErrorHandling;
using BallastLine.Api.Health;
using BallastLine.Application;
using BallastLine.Infrastructure;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddApplication(builder.Configuration);
builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddErrorHandling();

var app = builder.Build();

app.UseErrorHandling();

app.MapHealthChecks("/health", new HealthCheckOptions { ResponseWriter = HealthResponseWriter.WriteAsync })
    .AllowAnonymous();

app.Run();

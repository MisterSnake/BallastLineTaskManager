using System.Diagnostics;

namespace BallastLine.Api.ErrorHandling;

internal static class RequestTrace
{
    /// <summary>The identifier that links a client-reported error to the server logs.</summary>
    public static string IdOf(HttpContext httpContext) => Activity.Current?.Id ?? httpContext.TraceIdentifier;
}

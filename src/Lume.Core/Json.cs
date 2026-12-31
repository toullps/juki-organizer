using System.Text.Json;
using System.Text.Json.Nodes;

namespace Lume.Core;

public static class Json
{
    public static string? Str(this JsonNode? o, string key) =>
        o is JsonObject obj && obj[key] is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;

    public static int? Int(this JsonNode? o, string key)
    {
        if (o is not JsonObject obj || obj[key] is not JsonValue v) return null;
        if (v.GetValueKind() != JsonValueKind.Number) return null;
        return (int)double.Parse(v.ToJsonString(), System.Globalization.CultureInfo.InvariantCulture);
    }

    public static bool Bool(this JsonNode? o, string key) =>
        o is JsonObject obj && obj[key] is JsonValue v && v.TryGetValue<bool>(out var b) && b;
}

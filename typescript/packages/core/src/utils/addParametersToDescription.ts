import { z } from "zod";

export function addParametersToDescription(description: string, schema: z.ZodTypeAny): string {
    let paramLines: string[] = [];

    // Check if schema is a ZodObject by using instanceof instead of internal _def
    if (schema instanceof z.ZodObject) {
        const shape = schema.shape;
        if (shape) {
            paramLines = Object.entries<z.ZodTypeAny>(shape).map(([key, value]) => {
                const isOptional = value.isOptional();
                const paramDescription = value.description || "";
                const typeStr = getTypeString(value);
                return `- ${key}${isOptional ? " (optional)" : ""} (${typeStr}): ${paramDescription}`;
            });
        }
    }

    return `${description}\n${paramLines.join("\n")}`;
}

function getTypeString(schema: z.ZodTypeAny): string {
    // Use instanceof checks instead of _def.typeName for Zod v4 compatibility
    if (schema instanceof z.ZodOptional) {
        return getTypeString(schema.unwrap() as z.ZodTypeAny);
    }
    if (schema instanceof z.ZodString) {
        return "string";
    }
    if (schema instanceof z.ZodNumber) {
        return "number";
    }
    if (schema instanceof z.ZodBoolean) {
        return "boolean";
    }
    if (schema instanceof z.ZodArray) {
        return "array";
    }
    if (schema instanceof z.ZodObject) {
        return "object";
    }
    return "unknown";
}

import { z } from "zod";

/**
 * Custom Zod to JSON Schema conversion utility for Zod v4 compatibility
 *
 * NOTE: This is a temporary custom implementation due to lack of Zod v4 support
 * in existing libraries. Both zod-to-json-schema and @finom/zod-to-json-schema
 * don't properly work with Zod v4.0.4 internal structure changes.
 *
 * Once official support is available, we should migrate back to:
 * https://github.com/StefanTerdell/zod-to-json-schema/pull/179
 *
 * This utility handles the most common Zod types needed for tool parameters:
 * - Objects with nested properties
 * - Primitive types (string, number, boolean)
 * - Arrays, Optional fields, Enums
 *
 * @param schema - Zod schema to convert
 * @returns JSON Schema v7 compatible object
 */
// biome-ignore lint/suspicious/noExplicitAny: Zod internal types require any for compatibility
export function zodToJsonSchemaSimple(schema: z.ZodType<any>): any {
    // biome-ignore lint/suspicious/noExplicitAny: Zod internal structure access requires any
    const def = (schema as any)._def;

    // Zod v4 uses type instead of typeName
    const typeName = def.type || def.typeName;

    if (!typeName) {
        console.warn("Unknown Zod schema type", def);
        return { type: "string" };
    }

    if (typeName === "object") {
        const shape = typeof def.shape === "function" ? def.shape() : def.shape;
        // biome-ignore lint/suspicious/noExplicitAny: JSON Schema allows any property types
        const properties: Record<string, any> = {};
        const required: string[] = [];

        for (const key in shape) {
            const field = shape[key];
            properties[key] = zodToJsonSchemaSimple(field);

            // Check if field is optional - in Zod v4, optional fields have def.type === "optional"
            // biome-ignore lint/suspicious/noExplicitAny: Zod internal structure access requires any
            const fieldDef = (field as any).def;
            if (fieldDef && fieldDef.type !== "optional") {
                required.push(key);
            }
        }

        // biome-ignore lint/suspicious/noExplicitAny: JSON Schema result type is flexible
        const result: any = {
            type: "object",
            properties,
            required,
        };
        if (schema.description) {
            result.description = schema.description;
        }

        return result;
    }

    if (typeName === "string") {
        // biome-ignore lint/suspicious/noExplicitAny: JSON Schema result type is flexible
        const result: any = {
            type: "string",
        };
        if (schema.description) {
            result.description = schema.description;
        }
        return result;
    }

    if (typeName === "number") {
        // biome-ignore lint/suspicious/noExplicitAny: JSON Schema result type is flexible
        const result: any = {
            type: "number",
        };
        if (schema.description) {
            result.description = schema.description;
        }
        return result;
    }

    if (typeName === "boolean") {
        return { type: "boolean" };
    }

    if (typeName === "array") {
        // biome-ignore lint/suspicious/noExplicitAny: JSON Schema result type is flexible
        const result: any = {
            type: "array",
            items: zodToJsonSchemaSimple(def.type),
        };
        if (schema.description) {
            result.description = schema.description;
        }
        return result;
    }

    if (typeName === "enum") {
        // biome-ignore lint/suspicious/noExplicitAny: JSON Schema result type is flexible
        const result: any = {
            type: "string",
            enum: def.values,
        };
        if (schema.description) {
            result.description = schema.description;
        }
        return result;
    }

    if (typeName === "optional") {
        const inner = zodToJsonSchemaSimple(def.innerType);
        if (schema.description) {
            inner.description = schema.description;
        }
        return inner;
    }

    // Fallback for unsupported types
    console.warn(`zodToJsonSchemaSimple: Unknown Zod type ${typeName}, falling back to string`);
    return {
        type: "string",
    };
}

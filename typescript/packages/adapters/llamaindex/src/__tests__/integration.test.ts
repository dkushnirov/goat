import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { type Balance, type Chain, PluginBase, type Signature, WalletClientBase, createTool } from "@goat-sdk/core";

import { getOnChainTools } from "../index";

// Mock Wallet Client
class MockWalletClient extends WalletClientBase {
    getAddress(): string {
        return "0x1234567890abcdef1234567890abcdef12345678";
    }

    getChain(): Chain {
        return {
            type: "evm",
            id: 1,
            nativeCurrency: {
                name: "Ethereum",
                symbol: "ETH",
                decimals: 18,
            },
        };
    }

    async signMessage(message: string): Promise<Signature> {
        return { signature: `mock_signature_for_${message}` };
    }

    async balanceOf(address: string, tokenAddress?: string): Promise<Balance> {
        return {
            decimals: 18,
            symbol: tokenAddress ? "TOKEN" : "ETH",
            name: tokenAddress ? "Mock Token" : "Ethereum",
            value: "100.5",
            inBaseUnits: "100500000000000000000",
        };
    }
}

// Mock Plugin
class MockPlugin extends PluginBase<MockWalletClient> {
    constructor() {
        super("mock-plugin", []);
    }

    supportsChain(): boolean {
        return true;
    }

    getTools() {
        return [
            createTool(
                {
                    name: "mock_transfer",
                    description: "Transfer tokens to another address",
                    inputSchema: z.object({
                        recipient: z.string().describe("Recipient address"),
                        amount: z.string().describe("Amount to transfer"),
                    }),
                },
                async ({ recipient, amount }) => {
                    return {
                        hash: `transfer-${recipient}-${amount}`,
                    };
                },
            ),
        ];
    }
}

describe("LlamaIndex Adapter", () => {
    let mockWallet: MockWalletClient;
    let mockPlugin: MockPlugin;

    beforeEach(() => {
        mockWallet = new MockWalletClient();
        mockPlugin = new MockPlugin();
    });

    describe("getOnChainTools", () => {
        it("should convert GOAT tools to LlamaIndex FunctionTool format", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            expect(tools).toHaveLength(5); // 4 core + 1 plugin tool

            // Verify each tool has the expected structure
            for (const tool of tools) {
                expect(tool).toHaveProperty("call");
                expect(tool).toHaveProperty("metadata");

                expect(typeof tool.metadata.name).toBe("string");
                expect(typeof tool.metadata.description).toBe("string");
                expect(typeof tool.metadata.parameters).toBe("object");
                expect(typeof tool.call).toBe("function");

                // Verify JSON Schema structure
                // biome-ignore lint/suspicious/noExplicitAny: Testing requires type casting for JSON schema
                const schema = tool.metadata.parameters as any;
                expect(schema).toHaveProperty("$schema");
                expect(schema.$schema).toBe("http://json-schema.org/draft-07/schema#");
            }
        });

        it("should properly configure FunctionTool with correct metadata", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferTool = tools.find((tool) => tool.metadata.name === "mock_transfer");
            expect(transferTool).toBeDefined();

            expect(transferTool?.metadata.name).toBe("mock_transfer");
            expect(transferTool?.metadata.description).toBe("Transfer tokens to another address");

            // biome-ignore lint/suspicious/noExplicitAny: Testing requires type casting for JSON schema
            const parameters = transferTool?.metadata.parameters as any;
            expect(parameters).toHaveProperty("$schema");
            expect(parameters.$schema).toBe("http://json-schema.org/draft-07/schema#");
            expect(parameters.type).toBe("object");
            expect(parameters.properties).toHaveProperty("recipient");
            expect(parameters.properties).toHaveProperty("amount");
        });

        it("should create executable function tools", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferTool = tools.find((tool) => tool.metadata.name === "mock_transfer");
            expect(transferTool).toBeDefined();

            // Execute the tool
            const result = await transferTool?.call({
                recipient: "0xtest",
                amount: "1.0",
            });

            expect(result).toEqual({
                hash: "transfer-0xtest-1.0",
            });
        });

        it("should handle tools with no plugins", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [],
            });

            expect(tools).toHaveLength(4); // Only core tools

            // Verify core tools are present
            const toolNames = tools.map((t) => t.metadata.name);
            expect(toolNames).toContain("get_balance");
            expect(toolNames).toContain("get_address");
            expect(toolNames).toContain("sign_message");
            expect(toolNames).toContain("get_chain");
        });

        it("should preserve parameter validation through Zod schemas", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferTool = tools.find((tool) => tool.metadata.name === "mock_transfer");
            expect(transferTool).toBeDefined();

            // The JSON schema should properly represent Zod validation rules
            // biome-ignore lint/suspicious/noExplicitAny: Testing requires type casting for JSON schema
            const schema = transferTool?.metadata.parameters as any;
            expect(schema).toHaveProperty("$schema");
            expect(schema.$schema).toBe("http://json-schema.org/draft-07/schema#");
            expect(schema.type).toBe("object");
            expect(schema.properties?.recipient).toEqual({
                type: "string",
                description: "Recipient address",
            });
            expect(schema.properties?.amount).toEqual({
                type: "string",
                description: "Amount to transfer",
            });
            expect(schema.required).toContain("recipient");
            expect(schema.required).toContain("amount");
        });

        it("should convert Zod schemas to JSON Schema v7 format", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferTool = tools.find((tool) => tool.metadata.name === "mock_transfer");
            expect(transferTool).toBeDefined();

            // biome-ignore lint/suspicious/noExplicitAny: Testing requires type casting for JSON schema
            const schema = transferTool?.metadata.parameters as any;

            // Should be valid JSON Schema v7
            expect(schema).toHaveProperty("$schema");
            expect(schema.$schema).toBe("http://json-schema.org/draft-07/schema#");
            expect(schema).toHaveProperty("type", "object");
            expect(schema).toHaveProperty("properties");
            expect(schema).toHaveProperty("required");
            expect(Array.isArray(schema.required)).toBe(true);
            expect(schema.additionalProperties).toBe(false);
        });

        it("should preserve field descriptions in JSON Schema", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferTool = tools.find((tool) => tool.metadata.name === "mock_transfer");
            expect(transferTool).toBeDefined();

            // biome-ignore lint/suspicious/noExplicitAny: Testing requires type casting for JSON schema
            const schema = transferTool?.metadata.parameters as any;
            expect(schema).toHaveProperty("$schema");
            expect(schema.$schema).toBe("http://json-schema.org/draft-07/schema#");
            expect(schema.properties?.recipient?.description).toBe("Recipient address");
            expect(schema.properties?.amount?.description).toBe("Amount to transfer");
        });
    });

    describe("Integration", () => {
        it("should be compatible with LlamaIndex workflow", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            // Verify tools can be used in LlamaIndex context
            for (const tool of tools) {
                expect(tool).toHaveProperty("call");
                expect(tool).toHaveProperty("metadata");
                expect(tool.metadata).toHaveProperty("name");
                expect(tool.metadata).toHaveProperty("description");
                expect(tool.metadata).toHaveProperty("parameters");

                // Verify parameters is valid JSON Schema
                // biome-ignore lint/suspicious/noExplicitAny: Testing requires type casting for JSON schema
                const schema = tool.metadata.parameters as any;
                expect(schema).toHaveProperty("$schema");
                expect(schema.$schema).toBe("http://json-schema.org/draft-07/schema#");
            }
        });

        it("should handle tool execution with proper parameter validation", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferTool = tools.find((tool) => tool.metadata.name === "mock_transfer");
            expect(transferTool).toBeDefined();

            // Valid parameters should work
            const result = await transferTool?.call({
                recipient: "0x1234567890123456789012345678901234567890",
                amount: "100.5",
            });

            expect(result.hash).toContain("transfer-");
            expect(result.hash).toContain("0x1234567890123456789012345678901234567890");
            expect(result.hash).toContain("100.5");
        });
    });

    describe("Type Safety", () => {
        it("should maintain type safety through the transformation", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            // TypeScript should infer the correct types
            const transferTool = tools.find((tool) => tool.metadata.name === "mock_transfer");
            expect(typeof transferTool?.call).toBe("function");
            expect(typeof transferTool?.metadata).toBe("object");
            expect(typeof transferTool?.metadata.description).toBe("string");
            expect(typeof transferTool?.metadata.parameters).toBe("object");
        });
    });
});

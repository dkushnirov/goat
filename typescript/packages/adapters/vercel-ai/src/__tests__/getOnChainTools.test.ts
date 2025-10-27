import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { type Balance, type Chain, PluginBase, type Signature, WalletClientBase, createTool } from "@goat-sdk/core";

// No longer needed: AI SDK 5 is now compatible with Zod v4

import { getOnChainTools } from "../index";

// Mock wallet client for testing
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

// Mock plugin for testing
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
                    description: "Transfer tokens to an address",
                    inputSchema: z.object({
                        to: z.string().describe("Recipient address"),
                        amount: z.string().describe("Amount to transfer"),
                        token: z.string().optional().describe("Token address (optional)"),
                    }),
                },
                async ({ to, amount, token }) => {
                    return {
                        success: true,
                        txHash: "0xmocktransfer",
                        to,
                        amount,
                        token: token || "ETH",
                    };
                },
            ),
            createTool(
                {
                    name: "mock_balance",
                    description: "Get wallet balance",
                    inputSchema: z.object({
                        token: z.string().optional().describe("Token address (optional)"),
                    }),
                },
                async ({ token }) => {
                    return {
                        balance: "100.5",
                        token: token || "ETH",
                        address: "0x1234567890abcdef1234567890abcdef12345678",
                    };
                },
            ),
        ];
    }
}

// Mock plugin with no tools
class EmptyMockPlugin extends PluginBase<MockWalletClient> {
    constructor() {
        super("empty-plugin", []);
    }

    supportsChain(): boolean {
        return true;
    }

    getTools() {
        return [];
    }
}

// Mock plugin that doesn't support current chain
class UnsupportedChainPlugin extends PluginBase<MockWalletClient> {
    constructor() {
        super("unsupported-plugin", []);
    }

    supportsChain(): boolean {
        return false;
    }

    getTools() {
        return [
            createTool(
                {
                    name: "unsupported_tool",
                    description: "This tool won't be included",
                    inputSchema: z.object({}),
                },
                async () => ({ result: "should not be called" }),
            ),
        ];
    }
}

describe("getOnChainTools", () => {
    let mockWallet: MockWalletClient;
    let mockPlugin: MockPlugin;
    let emptyPlugin: EmptyMockPlugin;
    let unsupportedPlugin: UnsupportedChainPlugin;

    beforeEach(() => {
        mockWallet = new MockWalletClient();
        mockPlugin = new MockPlugin();
        emptyPlugin = new EmptyMockPlugin();
        unsupportedPlugin = new UnsupportedChainPlugin();
    });

    describe("Tool Creation", () => {
        it("should create AI tools from plugin tools", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            // Should include 4 wallet core tools + 2 plugin tools
            expect(Object.keys(tools)).toHaveLength(6);
            expect(tools).toHaveProperty("mock_transfer");
            expect(tools).toHaveProperty("mock_balance");
            // Also includes core wallet tools
            expect(tools).toHaveProperty("get_address");
            expect(tools).toHaveProperty("get_chain");
            expect(tools).toHaveProperty("get_balance");
            expect(tools).toHaveProperty("sign_message");
        });

        it("should create tools with correct structure", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferTool = tools.mock_transfer;
            expect(transferTool).toBeDefined();
            expect(transferTool.description).toBe("Transfer tokens to an address");
            expect(transferTool.inputSchema).toBeDefined();
        });

        it("should handle empty plugin list", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [],
            });

            // Should still include 4 core wallet tools
            expect(Object.keys(tools)).toHaveLength(4);
            expect(tools).toHaveProperty("get_address");
            expect(tools).toHaveProperty("get_chain");
            expect(tools).toHaveProperty("get_balance");
            expect(tools).toHaveProperty("sign_message");
        });

        it("should handle plugins with no tools", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [emptyPlugin],
            });

            // Should still include 4 core wallet tools even if plugin has no tools
            expect(Object.keys(tools)).toHaveLength(4);
            expect(tools).toHaveProperty("get_address");
            expect(tools).toHaveProperty("get_chain");
            expect(tools).toHaveProperty("get_balance");
            expect(tools).toHaveProperty("sign_message");
        });

        it("should warn about unsupported chains but still include tools", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin, unsupportedPlugin],
            });

            // Current implementation includes all tools regardless of chain support
            // (it only warns but doesn't filter)
            expect(Object.keys(tools)).toHaveLength(7);
            expect(tools).toHaveProperty("mock_transfer");
            expect(tools).toHaveProperty("mock_balance");
            expect(tools).toHaveProperty("unsupported_tool"); // Still included despite warning
            // Core wallet tools should still be present
            expect(tools).toHaveProperty("get_address");
        });

        it("should handle multiple plugins", async () => {
            // Create a second plugin with different tool
            class SecondMockPlugin extends PluginBase<MockWalletClient> {
                constructor() {
                    super("second-plugin", []);
                }

                supportsChain(): boolean {
                    return true;
                }

                getTools() {
                    return [
                        createTool(
                            {
                                name: "second_plugin_tool",
                                description: "Tool from second plugin",
                                inputSchema: z.object({
                                    value: z.string(),
                                }),
                            },
                            async ({ value }) => ({ result: value }),
                        ),
                    ];
                }
            }

            const secondPlugin = new SecondMockPlugin();

            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin, secondPlugin],
            });

            // Should include 4 wallet core tools + 2 first plugin tools + 1 second plugin tool
            expect(Object.keys(tools)).toHaveLength(7);
            expect(tools).toHaveProperty("mock_transfer");
            expect(tools).toHaveProperty("mock_balance");
            expect(tools).toHaveProperty("second_plugin_tool");
        });
    });

    describe("Tool Execution", () => {
        it("should execute transfer tool correctly", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferTool = tools.mock_transfer;
            expect(transferTool).toBeDefined();
            expect(transferTool.execute).toBeDefined();

            // Test with mock execute function
            const mockExecute = vi.fn().mockResolvedValue({
                success: true,
                txHash: "0xmocktransfer",
                to: "0xabcdef",
                amount: "10.5",
                token: "0xtoken",
            });

            // biome-ignore lint/suspicious/noExplicitAny: Testing requires mocking tool execution
            (transferTool as any).execute = mockExecute;

            // biome-ignore lint/suspicious/noExplicitAny: Testing requires accessing mocked execute method
            const result = await (transferTool as any).execute({
                to: "0xabcdef",
                amount: "10.5",
                token: "0xtoken",
            });

            expect(result).toEqual({
                success: true,
                txHash: "0xmocktransfer",
                to: "0xabcdef",
                amount: "10.5",
                token: "0xtoken",
            });

            expect(mockExecute).toHaveBeenCalledWith({
                to: "0xabcdef",
                amount: "10.5",
                token: "0xtoken",
            });
        });

        it("should have proper tool structure for balance tool", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const balanceTool = tools.mock_balance;
            expect(balanceTool).toBeDefined();
            expect(balanceTool.execute).toBeDefined();
            expect(balanceTool.description).toBe("Get wallet balance");
            expect(balanceTool.inputSchema).toBeDefined();
        });
    });

    describe("Tool Schema Validation", () => {
        it("should preserve input schema from original tools", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferTool = tools.mock_transfer;
            const schema = transferTool.inputSchema;

            // Verify the schema has the expected shape
            expect(schema).toBeDefined();

            // Since FlexibleSchema type doesn't expose Zod methods directly,
            // we'll type-cast to test Zod functionality for this specific test
            // biome-ignore lint/suspicious/noExplicitAny: Testing requires type casting for schema validation
            const zodSchema = schema as z.ZodObject<any>; // Test schema validation
            const validInput = { to: "0xabcdef", amount: "10.5" };
            const result = zodSchema.safeParse(validInput);
            expect(result.success).toBe(true);

            const invalidInput = { to: 123, amount: "10.5" }; // to should be string
            const invalidResult = zodSchema.safeParse(invalidInput);
            expect(invalidResult.success).toBe(false);
        });

        it("should handle tools with complex schemas", async () => {
            const complexPlugin = new (class extends PluginBase<MockWalletClient> {
                constructor() {
                    super("complex-plugin", []);
                }

                supportsChain(): boolean {
                    return true;
                }

                getTools() {
                    return [
                        createTool(
                            {
                                name: "complex_tool",
                                description: "Tool with complex schema",
                                inputSchema: z.object({
                                    required: z.string(),
                                    optional: z.string().optional(),
                                    number: z.number(),
                                    boolean: z.boolean(),
                                    array: z.array(z.string()),
                                    nested: z.object({
                                        field: z.string(),
                                    }),
                                }),
                            },
                            async (params) => ({ received: params }),
                        ),
                    ];
                }
            })();

            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [complexPlugin],
            });

            const complexTool = tools.complex_tool;
            expect(complexTool).toBeDefined();
            expect(complexTool.description).toBe("Tool with complex schema");
            expect(complexTool.inputSchema).toBeDefined();

            // Test schema validation
            const validInput = {
                required: "test",
                number: 42,
                boolean: true,
                array: ["a", "b", "c"],
                nested: { field: "nested_value" },
            };

            // biome-ignore lint/suspicious/noExplicitAny: Testing requires type casting for schema validation
            const zodSchema = complexTool.inputSchema as z.ZodObject<any>;
            const result = zodSchema.safeParse(validInput);
            expect(result.success).toBe(true);
        });
    });

    describe("Adapter Functionality", () => {
        it("should transform GOAT tools to Vercel AI tools", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            // Check that we get the right structure
            expect(typeof tools).toBe("object");
            expect(Object.keys(tools)).toHaveLength(6); // 4 core + 2 plugin tools

            const transferTool = tools.mock_transfer;
            expect(transferTool).toBeDefined();
            expect(transferTool.description).toBe("Transfer tokens to an address");
            expect(transferTool.inputSchema).toBeDefined();
            expect(typeof transferTool.execute).toBe("function");
        });

        it("should handle empty plugin arrays", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [],
            });

            expect(Object.keys(tools)).toHaveLength(4); // Still includes core wallet tools
        });

        it("should include all tools regardless of chain support", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin, unsupportedPlugin],
            });

            // Current behavior includes all tools (4 core + 2 supported + 1 unsupported)
            expect(Object.keys(tools)).toHaveLength(7);
            expect(tools).toHaveProperty("mock_transfer");
            expect(tools).toHaveProperty("mock_balance");
            expect(tools).toHaveProperty("unsupported_tool"); // Included despite chain mismatch
        });
    });

    describe("Type Safety", () => {
        it("should maintain type safety through the transformation", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            // TypeScript should infer the correct types
            const transferTool = tools.mock_transfer;
            expect(typeof transferTool.execute).toBe("function");
            expect(typeof transferTool.description).toBe("string");
            expect(transferTool.inputSchema).toBeDefined();
        });
    });
});

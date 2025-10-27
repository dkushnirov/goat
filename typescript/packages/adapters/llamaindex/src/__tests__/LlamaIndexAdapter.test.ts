import { type Balance, type Chain, PluginBase, type Signature, WalletClientBase, createTool } from "@goat-sdk/core";
import { FunctionTool } from "llamaindex";
import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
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
                    }),
                },
                async (parameters) => ({
                    hash: `0x${parameters.to}${parameters.amount}`,
                    to: parameters.to,
                    amount: parameters.amount,
                }),
            ),
            createTool(
                {
                    name: "mock_balance",
                    description: "Get balance of an address",
                    inputSchema: z.object({
                        address: z.string().describe("Address to check balance"),
                        token: z.string().optional().describe("Token address (optional)"),
                    }),
                },
                async (parameters) => ({
                    address: parameters.address,
                    balance: "100.5",
                    token: parameters.token || "ETH",
                }),
            ),
            createTool(
                {
                    name: "mock_complex",
                    description: "Complex tool with nested parameters",
                    inputSchema: z.object({
                        items: z.array(z.string()).describe("Array of items"),
                        config: z
                            .object({
                                enabled: z.boolean().describe("Whether enabled"),
                                count: z.number().describe("Number count"),
                            })
                            .describe("Configuration object"),
                        status: z.enum(["active", "inactive"]).describe("Status enum"),
                    }),
                },
                async (parameters) => ({
                    processed: parameters.items.length,
                    config: parameters.config,
                    status: parameters.status,
                }),
            ),
        ];
    }
}

describe("LlamaIndex Adapter", () => {
    let mockPlugin: MockPlugin;
    let mockWallet: MockWalletClient;

    beforeEach(() => {
        mockWallet = new MockWalletClient();
        mockPlugin = new MockPlugin();
    });

    describe("getOnChainTools", () => {
        it("should return LlamaIndex FunctionTool instances", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            expect(tools).toHaveLength(7); // 3 from mock plugin + 4 core tools
            for (const tool of tools) {
                expect(tool).toBeInstanceOf(FunctionTool);
            }
        });

        it("should include correct tool metadata for mock tools", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            // Find our mock tools (filter out core tools)
            const mockTools = tools.filter((tool: any) => tool.metadata.name.startsWith("mock_"));

            expect(mockTools).toHaveLength(3);
            const toolNames = mockTools.map((tool: any) => tool.metadata.name);

            expect(toolNames).toEqual(["mock_transfer", "mock_balance", "mock_complex"]);
        });

        it("should generate proper JSON schemas for tool parameters", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferTool = tools.find((tool: any) => tool.metadata.name === "mock_transfer") as any;

            expect(transferTool.metadata.parameters).toEqual({
                type: "object",
                properties: {
                    to: {
                        type: "string",
                        description: "Recipient address",
                    },
                    amount: {
                        type: "string",
                        description: "Amount to transfer",
                    },
                },
                required: ["to", "amount"],
            });
        });

        it("should handle optional parameters correctly", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const balanceTool = tools.find((tool: any) => tool.metadata.name === "mock_balance") as any;

            expect(balanceTool.metadata.parameters).toEqual({
                type: "object",
                properties: {
                    address: {
                        type: "string",
                        description: "Address to check balance",
                    },
                    token: {
                        type: "string",
                        description: "Token address (optional)",
                    },
                },
                required: ["address"],
            });
        });

        it("should handle complex nested parameters", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const complexTool = tools.find((tool: any) => tool.metadata.name === "mock_complex") as any;

            expect(complexTool.metadata.parameters).toEqual({
                type: "object",
                properties: {
                    items: {
                        type: "array",
                        items: { type: "string" },
                        description: "Array of items",
                    },
                    config: {
                        type: "object",
                        properties: {
                            enabled: {
                                type: "boolean",
                                description: "Whether enabled",
                            },
                            count: {
                                type: "number",
                                description: "Number count",
                            },
                        },
                        required: ["enabled", "count"],
                        description: "Configuration object",
                    },
                    status: {
                        type: "string",
                        enum: ["active", "inactive"],
                        description: "Status enum",
                    },
                },
                required: ["items", "config", "status"],
            });
        });

        it("should execute tools and return results", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferTool = tools.find((tool: any) => tool.metadata.name === "mock_transfer") as any;

            const result = await transferTool.call({
                to: "0xabc123",
                amount: "10.5",
            });

            expect(result).toEqual({
                hash: "0x0xabc12310.5",
                to: "0xabc123",
                amount: "10.5",
            });
        });

        it("should handle optional parameters in tool execution", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const balanceTool = tools.find((tool: any) => tool.metadata.name === "mock_balance") as any;

            // Test without optional parameter
            const result1 = await balanceTool.call({ address: "0x123" });
            expect(result1).toEqual({
                address: "0x123",
                balance: "100.5",
                token: "ETH",
            });

            // Test with optional parameter
            const result2 = await balanceTool.call({
                address: "0x123",
                token: "0xabc",
            });
            expect(result2).toEqual({
                address: "0x123",
                balance: "100.5",
                token: "0xabc",
            });
        });

        it("should handle complex parameters in tool execution", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const complexTool = tools.find((tool: any) => tool.metadata.name === "mock_complex") as any;

            const result = await complexTool.call({
                items: ["a", "b", "c"],
                config: { enabled: true, count: 3 },
                status: "active",
            });

            expect(result).toEqual({
                processed: 3,
                config: { enabled: true, count: 3 },
                status: "active",
            });
        });

        it("should handle empty plugin array", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [],
            });

            // Should only have core wallet tools
            expect(tools).toHaveLength(4); // get_address, get_chain, get_balance, sign_message

            const toolNames = tools.map((tool: any) => tool.metadata.name);
            expect(toolNames).toEqual(["get_address", "get_chain", "get_balance", "sign_message"]);
        });

        it("should include core wallet tools", async () => {
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const coreToolNames = tools
                .filter((tool: any) =>
                    ["get_address", "get_chain", "get_balance", "sign_message"].includes(tool.metadata.name),
                )
                .map((tool: any) => tool.metadata.name);

            expect(coreToolNames).toEqual(["get_address", "get_chain", "get_balance", "sign_message"]);
        });
    });

    describe("multiple plugins", () => {
        it("should handle multiple plugins", async () => {
            class SecondPlugin extends PluginBase<MockWalletClient> {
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
                                name: "second_tool",
                                description: "Second plugin tool",
                                inputSchema: z.object({
                                    data: z.string().describe("Input data"),
                                }),
                            },
                            async (parameters) => ({
                                transformed: parameters.data.toUpperCase(),
                            }),
                        ),
                    ];
                }
            }

            const secondPlugin = new SecondPlugin();
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [mockPlugin, secondPlugin],
            });

            expect(tools).toHaveLength(8); // 3 core + 3 mock + 1 second + 1 sign_message

            const toolNames = tools.map((tool: any) => tool.metadata.name);
            expect(toolNames).toContain("second_tool");
        });
    });

    describe("edge cases", () => {
        it("should handle plugins with no tools", async () => {
            class EmptyPlugin extends PluginBase<MockWalletClient> {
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

            const emptyPlugin = new EmptyPlugin();
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [emptyPlugin],
            });

            // Should only have core tools
            expect(tools).toHaveLength(4);
        });

        it("should handle plugins that don't support the chain", async () => {
            class UnsupportedPlugin extends PluginBase<MockWalletClient> {
                constructor() {
                    super("unsupported-plugin", []);
                }

                supportsChain(): boolean {
                    return false; // Doesn't support any chain
                }

                getTools() {
                    return [
                        createTool(
                            {
                                name: "unsupported_tool",
                                description: "This tool won't be included",
                                inputSchema: z.object({}),
                            },
                            async () => ({ result: "test" }),
                        ),
                    ];
                }
            }

            const unsupportedPlugin = new UnsupportedPlugin();
            const tools = await getOnChainTools({
                wallet: mockWallet,
                plugins: [unsupportedPlugin],
            });

            // Should only have core tools since plugin doesn't support chain
            expect(tools).toHaveLength(4);

            const toolNames = tools.map((tool: any) => tool.metadata.name);
            expect(toolNames).not.toContain("unsupported_tool");
        });
    });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { type Balance, type Chain, PluginBase, type Signature, WalletClientBase, createTool } from "@goat-sdk/core";

import { type HandlerCallback, ModelClass, composeContext, generateObjectV2, generateText } from "@ai16z/eliza";

import { getOnChainActions } from "../index";

// Mock Eliza functions
vi.mock("@ai16z/eliza", async () => {
    const actual = await vi.importActual("@ai16z/eliza");
    return {
        ...actual,
        composeContext: vi.fn(),
        generateObjectV2: vi.fn(),
        generateText: vi.fn(),
        ModelClass: { LARGE: "large" },
    };
});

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

// Mock runtime for testing - use any to bypass complex Eliza type requirements
// biome-ignore lint/suspicious/noExplicitAny: Testing requires simplified mock
const createMockRuntime = (): any => ({
    composeState: vi.fn(),
    updateRecentMessageState: vi.fn(),
});

// Mock memory and state with simplified structures
// biome-ignore lint/suspicious/noExplicitAny: Testing requires simplified mock
const createMockMemory = (): any => ({
    id: "12345678-1234-1234-1234-123456789012",
    userId: "12345678-1234-1234-1234-123456789012",
    agentId: "12345678-1234-1234-1234-123456789012",
    roomId: "12345678-1234-1234-1234-123456789012",
    content: { text: "test message" },
    createdAt: Date.now(),
});

// biome-ignore lint/suspicious/noExplicitAny: Testing requires simplified mock
const createMockState = (): any => ({
    agentName: "Test Agent",
    bio: "Test Bio",
    lore: "Test Lore",
    recentMessages: "Test recent messages",
    providers: "Test providers",
    actionExamples: "Test action examples",
    knowledge: "Test knowledge",
    attachments: "Test attachments",
    actions: "Test actions",
    messageDirections: "",
    postDirections: "",
    roomId: "12345678-1234-1234-1234-123456789012",
    actors: "",
    recentMessagesData: [],
});

describe("getOnChainActions", () => {
    let mockWallet: MockWalletClient;
    let mockPlugin: MockPlugin;
    let emptyPlugin: EmptyMockPlugin;
    let unsupportedPlugin: UnsupportedChainPlugin;
    // biome-ignore lint/suspicious/noExplicitAny: Testing requires simplified mocks
    let mockRuntime: any;
    // biome-ignore lint/suspicious/noExplicitAny: Testing requires simplified mocks
    let mockMemory: any;
    // biome-ignore lint/suspicious/noExplicitAny: Testing requires simplified mocks
    let mockState: any;
    let mockCallback: HandlerCallback;

    beforeEach(() => {
        // Reset all mocks
        vi.clearAllMocks();

        // Initialize mock objects
        mockWallet = new MockWalletClient();
        mockPlugin = new MockPlugin();
        emptyPlugin = new EmptyMockPlugin();
        unsupportedPlugin = new UnsupportedChainPlugin();
        mockRuntime = createMockRuntime();
        mockMemory = createMockMemory();
        mockState = createMockState();
        mockCallback = vi.fn();

        // Mock Eliza functions
        // biome-ignore lint/suspicious/noExplicitAny: Testing requires mocking
        (composeContext as any).mockReturnValue("mocked context");
        // biome-ignore lint/suspicious/noExplicitAny: Testing requires mocking
        (generateObjectV2 as any).mockResolvedValue({ object: { to: "0xtest", amount: "1.0" } });
        // biome-ignore lint/suspicious/noExplicitAny: Testing requires mocking
        (generateText as any).mockResolvedValue("Generated response text");

        mockRuntime.composeState.mockResolvedValue(mockState);
        mockRuntime.updateRecentMessageState.mockResolvedValue(mockState);
    });

    describe("Action Creation", () => {
        it("should create Eliza actions from plugin tools", async () => {
            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            // Should include 4 wallet core tools + 2 plugin tools
            expect(actions).toHaveLength(6);

            // Check that actions have correct structure
            const transferAction = actions.find((action) => action.name === "MOCK_TRANSFER");
            expect(transferAction).toBeDefined();
            expect(transferAction?.description).toBe("Transfer tokens to an address");
            expect(transferAction?.handler).toBeDefined();
            expect(transferAction?.validate).toBeDefined();
            expect(transferAction?.examples).toEqual([]);
            expect(transferAction?.similes).toEqual([]);
        });

        it("should convert tool names to uppercase for action names", async () => {
            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const actionNames = actions.map((action) => action.name);
            expect(actionNames).toContain("MOCK_TRANSFER");
            expect(actionNames).toContain("MOCK_BALANCE");
            expect(actionNames).toContain("GET_ADDRESS");
            expect(actionNames).toContain("GET_CHAIN");
            expect(actionNames).toContain("GET_BALANCE");
            expect(actionNames).toContain("SIGN_MESSAGE");
        });

        it("should handle empty plugin list", async () => {
            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [],
            });

            // Should still include 4 core wallet tools
            expect(actions).toHaveLength(4);
            const actionNames = actions.map((action) => action.name);
            expect(actionNames).toContain("GET_ADDRESS");
            expect(actionNames).toContain("GET_CHAIN");
            expect(actionNames).toContain("GET_BALANCE");
            expect(actionNames).toContain("SIGN_MESSAGE");
        });

        it("should handle plugins with no tools", async () => {
            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [emptyPlugin],
            });

            // Should still include 4 core wallet tools
            expect(actions).toHaveLength(4);
        });

        it("should handle unsupported chain plugins", async () => {
            const consoleSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [unsupportedPlugin],
            });

            // Should warn about unsupported chain
            expect(consoleSpy).toHaveBeenCalledWith(
                expect.stringContaining("Plugin unsupported-plugin does not support evm"),
            );

            // Should still include tools (current implementation includes all tools despite warning)
            expect(actions).toHaveLength(5); // 4 core + 1 unsupported tool

            consoleSpy.mockRestore();
        });

        it("should handle multiple plugins", async () => {
            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [mockPlugin, emptyPlugin],
            });

            // Should include 4 wallet core tools + 2 plugin tools (empty plugin adds 0)
            expect(actions).toHaveLength(6);
        });
    });

    describe("Action Handler Execution", () => {
        it("should execute action handler successfully", async () => {
            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferAction = actions.find((action) => action.name === "MOCK_TRANSFER");
            expect(transferAction).toBeDefined();

            const result = await transferAction?.handler(mockRuntime, mockMemory, mockState, {}, mockCallback);

            expect(result).toBe(true);
            expect(mockCallback).toHaveBeenCalledWith({
                text: "Generated response text",
                content: {
                    success: true,
                    txHash: "0xmocktransfer",
                    to: "0xtest",
                    amount: "1.0",
                    token: "ETH",
                },
            });
        });

        it("should handle missing state by composing new state", async () => {
            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferAction = actions.find((action) => action.name === "MOCK_TRANSFER");

            await transferAction?.handler(
                mockRuntime,
                mockMemory,
                undefined, // No state provided
                {},
                mockCallback,
            );

            expect(mockRuntime.composeState).toHaveBeenCalledWith(mockMemory);
        });

        it("should update recent message state", async () => {
            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferAction = actions.find((action) => action.name === "MOCK_TRANSFER");

            await transferAction?.handler(mockRuntime, mockMemory, mockState, {}, mockCallback);

            expect(mockRuntime.updateRecentMessageState).toHaveBeenCalledWith(mockState);
        });

        it("should call composeContext for parameter generation", async () => {
            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferAction = actions.find((action) => action.name === "MOCK_TRANSFER");

            await transferAction?.handler(mockRuntime, mockMemory, mockState, {}, mockCallback);

            expect(composeContext).toHaveBeenCalledWith({
                state: mockState,
                template: expect.stringContaining("extract the following information for the action"),
            });
        });

        it("should call generateObjectV2 for parameter extraction", async () => {
            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferAction = actions.find((action) => action.name === "MOCK_TRANSFER");

            await transferAction?.handler(mockRuntime, mockMemory, mockState, {}, mockCallback);

            expect(generateObjectV2).toHaveBeenCalledWith({
                runtime: mockRuntime,
                context: "mocked context",
                modelClass: ModelClass.LARGE,
                schema: expect.any(Object),
            });
        });

        it("should call generateText for response generation", async () => {
            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferAction = actions.find((action) => action.name === "MOCK_TRANSFER");

            await transferAction?.handler(mockRuntime, mockMemory, mockState, {}, mockCallback);

            expect(generateText).toHaveBeenCalledWith({
                runtime: mockRuntime,
                context: "mocked context", // composeContext returns the mocked value
                modelClass: ModelClass.LARGE,
            });
        });
    });

    describe("Error Handling", () => {
        it("should handle invalid parameters", async () => {
            // Mock generateObjectV2 to return invalid parameters
            // biome-ignore lint/suspicious/noExplicitAny: Testing requires mocking
            (generateObjectV2 as any).mockResolvedValue({ object: { to: 123, amount: "invalid" } });

            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferAction = actions.find((action) => action.name === "MOCK_TRANSFER");

            const result = await transferAction?.handler(mockRuntime, mockMemory, mockState, {}, mockCallback);

            expect(result).toBe(false);
            expect(mockCallback).toHaveBeenCalledWith({
                text: expect.stringContaining("Invalid parameters for action mock_transfer"),
                content: { error: expect.any(String) },
            });
        });

        it("should handle tool execution errors", async () => {
            // Create a plugin with a tool that throws an error
            class ErrorPlugin extends PluginBase<MockWalletClient> {
                constructor() {
                    super("error-plugin", []);
                }

                supportsChain(): boolean {
                    return true;
                }

                getTools() {
                    return [
                        createTool(
                            {
                                name: "error_tool",
                                description: "Tool that throws an error",
                                inputSchema: z.object({
                                    value: z.string(),
                                }),
                            },
                            async () => {
                                throw new Error("Tool execution failed");
                            },
                        ),
                    ];
                }
            }

            const errorPlugin = new ErrorPlugin();
            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [errorPlugin],
            });

            const errorAction = actions.find((action) => action.name === "ERROR_TOOL");

            // Mock valid parameters
            // biome-ignore lint/suspicious/noExplicitAny: Testing requires mocking
            (generateObjectV2 as any).mockResolvedValue({ object: { value: "test" } });

            const result = await errorAction?.handler(mockRuntime, mockMemory, mockState, {}, mockCallback);

            expect(result).toBe(false);
            expect(mockCallback).toHaveBeenCalledWith({
                text: "Error executing action error_tool: Tool execution failed",
                content: { error: "Tool execution failed" },
            });
        });

        it("should handle non-Error exceptions", async () => {
            // Create a plugin with a tool that throws a non-Error object
            class StringErrorPlugin extends PluginBase<MockWalletClient> {
                constructor() {
                    super("string-error-plugin", []);
                }

                supportsChain(): boolean {
                    return true;
                }

                getTools() {
                    return [
                        createTool(
                            {
                                name: "string_error_tool",
                                description: "Tool that throws a string",
                                inputSchema: z.object({
                                    value: z.string(),
                                }),
                            },
                            async () => {
                                // biome-ignore lint/suspicious/noExplicitAny: Testing error handling
                                throw "String error" as any;
                            },
                        ),
                    ];
                }
            }

            const stringErrorPlugin = new StringErrorPlugin();
            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [stringErrorPlugin],
            });

            const errorAction = actions.find((action) => action.name === "STRING_ERROR_TOOL");

            // Mock valid parameters
            // biome-ignore lint/suspicious/noExplicitAny: Testing requires mocking
            (generateObjectV2 as any).mockResolvedValue({ object: { value: "test" } });

            const result = await errorAction?.handler(mockRuntime, mockMemory, mockState, {}, mockCallback);

            expect(result).toBe(false);
            expect(mockCallback).toHaveBeenCalledWith({
                text: "Error executing action string_error_tool: String error",
                content: { error: "String error" },
            });
        });

        it("should handle runtime errors during state composition", async () => {
            mockRuntime.composeState = vi.fn().mockRejectedValue(new Error("State composition failed"));

            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferAction = actions.find((action) => action.name === "MOCK_TRANSFER");

            const result = await transferAction?.handler(mockRuntime, mockMemory, undefined, {}, mockCallback);

            expect(result).toBe(false);
            expect(mockCallback).toHaveBeenCalledWith({
                text: expect.stringContaining("Error executing action mock_transfer"),
                content: { error: "State composition failed" },
            });
        });
    });

    describe("Action Validation", () => {
        it("should always validate actions as true", async () => {
            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            const transferAction = actions.find((action) => action.name === "MOCK_TRANSFER");
            const isValid = await transferAction?.validate(mockRuntime, mockMemory);

            expect(isValid).toBe(true);
        });
    });

    describe("Type Safety", () => {
        it("should maintain type safety through the transformation", async () => {
            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [mockPlugin],
            });

            // TypeScript should infer the correct types
            const transferAction = actions.find((action) => action.name === "MOCK_TRANSFER");
            expect(typeof transferAction?.handler).toBe("function");
            expect(typeof transferAction?.validate).toBe("function");
            expect(typeof transferAction?.description).toBe("string");
            expect(Array.isArray(transferAction?.examples)).toBe(true);
            expect(Array.isArray(transferAction?.similes)).toBe(true);
        });

        it("should handle actions with complex parameter schemas", async () => {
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

            const actions = await getOnChainActions({
                wallet: mockWallet,
                plugins: [complexPlugin],
            });

            const complexAction = actions.find((action) => action.name === "COMPLEX_TOOL");
            expect(complexAction).toBeDefined();
            expect(complexAction?.description).toBe("Tool with complex schema");

            // Mock complex parameters
            // biome-ignore lint/suspicious/noExplicitAny: Testing requires mocking
            (generateObjectV2 as any).mockResolvedValue({
                object: {
                    required: "test",
                    number: 42,
                    boolean: true,
                    array: ["a", "b", "c"],
                    nested: { field: "nested_value" },
                },
            });

            const result = await complexAction?.handler(mockRuntime, mockMemory, mockState, {}, mockCallback);

            expect(result).toBe(true);
        });
    });
});

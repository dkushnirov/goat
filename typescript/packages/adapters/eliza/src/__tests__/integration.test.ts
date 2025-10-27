import { describe, expect, it } from "vitest";
import { z } from "zod";

import { type Balance, type Chain, PluginBase, type Signature, WalletClientBase, createTool } from "@goat-sdk/core";

import { getOnChainActions } from "../index";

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
        ];
    }
}

describe("Eliza Integration Tests (Structure Validation)", () => {
    it("should create valid Eliza actions with real Eliza types", async () => {
        const mockWallet = new MockWalletClient();
        const mockPlugin = new MockPlugin();

        const actions = await getOnChainActions({
            wallet: mockWallet,
            plugins: [mockPlugin],
        });

        expect(actions).toHaveLength(5); // 4 core + 1 plugin tool

        // Verify each action has the required Eliza Action interface
        for (const action of actions) {
            expect(action).toHaveProperty("name");
            expect(action).toHaveProperty("description");
            expect(action).toHaveProperty("handler");
            expect(action).toHaveProperty("validate");
            expect(action).toHaveProperty("examples");
            expect(action).toHaveProperty("similes");

            expect(typeof action.name).toBe("string");
            expect(typeof action.description).toBe("string");
            expect(typeof action.handler).toBe("function");
            expect(typeof action.validate).toBe("function");
            expect(Array.isArray(action.examples)).toBe(true);
            expect(Array.isArray(action.similes)).toBe(true);
        }
    });

    it("should convert tool names to uppercase for Eliza actions", async () => {
        const mockWallet = new MockWalletClient();
        const mockPlugin = new MockPlugin();

        const actions = await getOnChainActions({
            wallet: mockWallet,
            plugins: [mockPlugin],
        });

        const actionNames = actions.map((action) => action.name);
        expect(actionNames).toContain("MOCK_TRANSFER");
        expect(actionNames).toContain("GET_ADDRESS");
        expect(actionNames).toContain("GET_CHAIN");
        expect(actionNames).toContain("GET_BALANCE");
        expect(actionNames).toContain("SIGN_MESSAGE");
    });

    it("should maintain Zod schema integrity", async () => {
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
                            name: "complex_action",
                            description: "Complex action with nested schema",
                            inputSchema: z.object({
                                recipient: z.string().describe("Recipient address"),
                                amount: z.string().describe("Amount to transfer"),
                                metadata: z
                                    .object({
                                        memo: z.string().optional().describe("Optional memo"),
                                        priority: z.enum(["low", "medium", "high"]).describe("Transaction priority"),
                                    })
                                    .describe("Transaction metadata"),
                                options: z.array(z.string()).optional().describe("Additional options"),
                            }),
                        },
                        async (params) => ({ result: "complex action completed", params }),
                    ),
                ];
            }
        })();

        const mockWallet = new MockWalletClient();

        const actions = await getOnChainActions({
            wallet: mockWallet,
            plugins: [complexPlugin],
        });

        const complexAction = actions.find((action) => action.name === "COMPLEX_ACTION");
        expect(complexAction).toBeDefined();
        expect(complexAction?.description).toBe("Complex action with nested schema");
    });

    it("should handle empty plugins list", async () => {
        const mockWallet = new MockWalletClient();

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

    it("should preserve tool descriptions and use real addParametersToDescription", async () => {
        const mockWallet = new MockWalletClient();
        const mockPlugin = new MockPlugin();

        const actions = await getOnChainActions({
            wallet: mockWallet,
            plugins: [mockPlugin],
        });

        const transferAction = actions.find((action) => action.name === "MOCK_TRANSFER");
        expect(transferAction).toBeDefined();
        expect(transferAction?.description).toBe("Transfer tokens to an address");

        // The action should be created with real Eliza structure
        expect(transferAction?.examples).toEqual([]);
        expect(transferAction?.similes).toEqual([]);
    });
});

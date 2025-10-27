# LlamaIndex Adapter Tests

This directory contains comprehensive tests for the GOAT SDK LlamaIndex adapter, which transforms GOAT tools into LlamaIndex FunctionTool format for AI agent workflows.

## Test Structure

### Integration Tests (`integration.test.ts`)
Real integration tests that validate the actual transformation from GOAT tools to LlamaIndex FunctionTool objects without mocking the LlamaIndex library. These tests ensure:

- **Tool Conversion**: GOAT tools are properly converted to LlamaIndex FunctionTool format
- **Metadata Preservation**: Tool names, descriptions, and parameter schemas are correctly transformed  
- **Schema Conversion**: Zod schemas are properly converted to JSON Schema v7 format for LlamaIndex compatibility
- **Execution Validation**: Tools can be executed with proper parameter validation
- **Type Safety**: TypeScript types are maintained throughout the transformation process

## Test Coverage

The test suite covers:

1. **Tool Transformation**
   - Conversion from GOAT tools to LlamaIndex FunctionTool objects
   - Proper metadata configuration (name, description, parameters)
   - JSON Schema generation from Zod schemas

2. **Core Functionality**
   - Core wallet tools (get_address, get_balance, sign_message, balanceOf)
   - Plugin tools with custom schemas
   - Parameter validation and execution

3. **Schema Conversion**  
   - Zod to JSON Schema v7 conversion
   - Field descriptions preservation
   - Required field handling
   - Type validation (string, object, array, etc.)

4. **Integration Compatibility**
   - LlamaIndex workflow compatibility
   - Proper tool execution interface
   - Parameter validation through JSON Schema

## Test Philosophy

These tests prioritize **real integration validation** over mocked unit tests. By using the actual LlamaIndex FunctionTool class, we ensure that:

- The adapter works with the real LlamaIndex API
- Schema transformations are compatible with LlamaIndex expectations  
- Tool execution follows LlamaIndex patterns
- Breaking changes in LlamaIndex dependencies are caught early

## Running Tests

```bash
# Run all tests
pnpm test

# Run specific test file
pnpm test integration.test.ts

# Run with coverage
pnpm test --coverage
```

## Test Examples

### Basic Tool Conversion
```typescript
const tools = await getOnChainTools({
    wallet: mockWallet,
    plugins: [mockPlugin],
});

// Verify FunctionTool structure
expect(tools[0]).toHaveProperty("call");
expect(tools[0]).toHaveProperty("metadata");
```

### Schema Validation
```typescript
const schema = tool.metadata.parameters as any;
expect(schema.type).toBe("object");
expect(schema.properties.recipient.type).toBe("string");
```

### Tool Execution
```typescript
const result = await tool.call({
    recipient: "0xtest",
    amount: "1.0",
});
expect(result.hash).toContain("transfer-");
```

## Key Test Utilities

- **MockWalletClient**: Simulates wallet operations for core tools
- **MockPlugin**: Provides sample plugin tools for testing
- **Real LlamaIndex Integration**: Uses actual FunctionTool class for authentic validation

This approach ensures robust integration testing while maintaining simplicity and reliability.
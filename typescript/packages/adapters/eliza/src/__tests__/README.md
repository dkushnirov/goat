# Eliza Adapter Tests

This directory contains comprehensive unit tests for the `@goat-sdk/adapter-eliza` package, including both mocked unit tests and real Eliza integration tests.

## Test Files

### 📄 `getOnChainActions.test.ts` - Comprehensive Unit Tests
Full unit test coverage with mocked Eliza functions to test internal logic and error handling.

### 📄 `integration.test.ts` - Real Eliza Integration Tests  
Integration tests using the real Eliza library (without mocking) to verify actual compatibility and functionality.

## Test Coverage

### ✅ Action Creation (`getOnChainActions`)
- Creating Eliza actions from GOAT tools
- Converting tool names to uppercase action names
- Handling empty plugin lists
- Handling plugins with no tools
- Managing unsupported chain plugins
- Processing multiple plugins

### ✅ Action Handler Execution (Unit Tests)
- Successful action execution with parameter generation and validation
- State composition and management
- Integration with Eliza's context composition system
- Parameter extraction using `generateObjectV2`
- Response generation using `generateText`

### ✅ Real Eliza Integration (Integration Tests)
- **No Eliza Mocking**: Uses actual Eliza library functions
- Verifies real Eliza Action interface compliance
- Tests actual `composeContext` integration
- Validates Zod schema conversion to Eliza format
- Confirms `addParametersToDescription` utility works correctly

### ✅ Error Handling
- Invalid parameter validation and error reporting
- Tool execution error handling with proper error messages
- Non-Error exception handling (string errors, etc.)
- Runtime error handling during state composition

### ✅ Action Validation
- Eliza action validation behavior (always returns true)

### ✅ Type Safety
- Maintaining type safety through GOAT tool to Eliza action transformation
- Handling complex parameter schemas with nested objects

## Test Structure

### Unit Tests (`getOnChainActions.test.ts`)
- **Mock Classes**: `MockWalletClient`, `MockPlugin`, `EmptyMockPlugin`, `UnsupportedChainPlugin`
- **Mock Eliza Runtime**: Simplified runtime mock that implements the required interface
- **Mock Eliza Functions**: Mocked `composeContext`, `generateObjectV2`, and `generateText`

### Integration Tests (`integration.test.ts`)
- **Real Eliza Library**: Uses actual `@ai16z/eliza` functions without mocking
- **Structure Validation**: Verifies actions conform to real Eliza Action interface
- **Schema Integration**: Tests Zod to Eliza schema conversion
- **Utility Functions**: Validates real utility function integration

## Running Tests

```bash
# Run all tests
pnpm test

# Run specific test file
pnpm test getOnChainActions.test.ts
pnpm test integration.test.ts

# Run tests with Turbo (from workspace root)
pnpm turbo test --filter="@goat-sdk/adapter-eliza"
```

## Test Results

- **24 tests total** (19 unit + 5 integration)
- **100% pass rate** 
- Tests integrated with the monorepo's Turbo build system
- Cached test results for faster subsequent runs
- Real Eliza library validation ensures actual compatibility

## Key Benefits

🔍 **Real Integration**: Integration tests use actual Eliza library to catch real compatibility issues  
🛡️ **Comprehensive Coverage**: Both unit tests (with mocks) and integration tests (without mocks)  
⚡ **Fast Execution**: Unit tests run quickly with mocks, integration tests validate real functionality  
🎯 **Type Safety**: Ensures compatibility with actual Eliza types and interfaces
import { AppConfigService } from '../config/app-config.service';
import { ClaudeGatewayService } from './claude-gateway.service';

// Mock the @anthropic-ai/sdk module
jest.mock('@anthropic-ai/sdk');

describe('ClaudeGatewayService', () => {
  let service: ClaudeGatewayService;
  let mockConfigService: Partial<AppConfigService>;
  let mockCreate: jest.Mock;

  beforeEach(() => {
    // Setup mock config service
    mockConfigService = {
      anthropicApiKey: 'test-api-key',
    };

    // Setup mock messages.create method
    mockCreate = jest.fn();

    // Get the Anthropic mock and set up the constructor
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sdk = require('@anthropic-ai/sdk');
    // eslint-disable-next-line @typescript-eslint/no-unsafe-call
    sdk.default.mockImplementation(() => ({
      messages: {
        create: mockCreate,
      },
    }));

    // Create service with mock config
    service = new ClaudeGatewayService(mockConfigService as AppConfigService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('generateAnalysis', () => {
    it('should return text content from a successful API response', async () => {
      const prompt = {
        system: 'You are a helpful assistant.',
        user: 'What is 2+2?',
      };

      const expectedText = 'The answer is 4.';
      mockCreate.mockResolvedValue({
        content: [
          {
            type: 'text',
            text: expectedText,
          },
        ],
      });

      const result = await service.generateAnalysis(prompt);

      expect(result).toBe(expectedText);
      expect(mockCreate).toHaveBeenCalledWith({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 1024,
        system: prompt.system,
        messages: [{ role: 'user', content: prompt.user }],
      });
    });

    it('should throw error if content array is empty', async () => {
      const prompt = {
        system: 'You are a helpful assistant.',
        user: 'What is 2+2?',
      };

      mockCreate.mockResolvedValue({
        content: [],
      });

      await expect(service.generateAnalysis(prompt)).rejects.toThrow(
        'Resposta da Claude API sem bloco de texto',
      );
    });

    it('should throw error if content[0] is not a text block', async () => {
      const prompt = {
        system: 'You are a helpful assistant.',
        user: 'What is 2+2?',
      };

      mockCreate.mockResolvedValue({
        content: [
          {
            type: 'tool_use',
            id: '123',
            name: 'some_tool',
            input: {},
          },
        ],
      });

      await expect(service.generateAnalysis(prompt)).rejects.toThrow(
        'Resposta da Claude API sem bloco de texto',
      );
    });
  });
});

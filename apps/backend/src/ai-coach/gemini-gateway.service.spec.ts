import { AppConfigService } from '../config/app-config.service';
import { GeminiGatewayService } from './gemini-gateway.service';

// Mock the @google/genai module
jest.mock('@google/genai');

describe('GeminiGatewayService', () => {
  let service: GeminiGatewayService;
  let mockConfigService: Partial<AppConfigService>;
  let mockGenerateContent: jest.Mock;

  beforeEach(() => {
    mockConfigService = {
      geminiApiKey: 'test-api-key',
    };

    mockGenerateContent = jest.fn();

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sdk = require('@google/genai');
    // eslint-disable-next-line @typescript-eslint/no-unsafe-call
    sdk.GoogleGenAI.mockImplementation(() => ({
      models: {
        generateContent: mockGenerateContent,
      },
    }));

    service = new GeminiGatewayService(mockConfigService as AppConfigService);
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
      mockGenerateContent.mockResolvedValue({ text: expectedText });

      const result = await service.generateAnalysis(prompt);

      expect(result).toBe(expectedText);
      expect(mockGenerateContent).toHaveBeenCalledWith({
        model: 'gemini-2.5-flash',
        contents: prompt.user,
        config: {
          systemInstruction: prompt.system,
          maxOutputTokens: 1024,
          thinkingConfig: { thinkingBudget: 0 },
        },
      });
    });

    it('should throw error if response text is undefined', async () => {
      const prompt = {
        system: 'You are a helpful assistant.',
        user: 'What is 2+2?',
      };

      mockGenerateContent.mockResolvedValue({ text: undefined });

      await expect(service.generateAnalysis(prompt)).rejects.toThrow(
        'Resposta da Gemini API sem texto',
      );
    });

    it('should throw error if response text is an empty string', async () => {
      const prompt = {
        system: 'You are a helpful assistant.',
        user: 'What is 2+2?',
      };

      mockGenerateContent.mockResolvedValue({ text: '' });

      await expect(service.generateAnalysis(prompt)).rejects.toThrow(
        'Resposta da Gemini API sem texto',
      );
    });
  });
});

import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
dotenv.config();

async function testGeminiAPI() {
  const apiKey = process.env.GEMINI_API_KEY;

  console.log('API Key:', apiKey ? `${apiKey.substring(0, 10)}...` : 'NOT FOUND');

  if (!apiKey) {
    console.error('Error: GEMINI_API_KEY not found in .env file');
    return;
  }

  const genAI = new GoogleGenerativeAI(apiKey);

  // Try different model names
  const modelsToTry = [
    'gemini-pro',
    'gemini-1.5-pro',
    'gemini-1.5-flash',
    'models/gemini-pro',
    'models/gemini-1.5-pro',
    'models/gemini-1.5-flash'
  ];

  console.log('\nTesting different model names...\n');

  for (const modelName of modelsToTry) {
    try {
      console.log(`Trying: ${modelName}`);
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent('Say hello');
      const response = result.response;
      const text = response.text();

      console.log(`✓ SUCCESS with ${modelName}`);
      console.log(`Response: ${text.substring(0, 50)}...\n`);
      break; // Stop on first success
    } catch (error) {
      console.log(`✗ Failed: ${error.message}\n`);
      if (modelName === 'gemini-pro') {
        console.log('Full error details:', error);
      }
    }
  }
}

testGeminiAPI().catch(console.error);

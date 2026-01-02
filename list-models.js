import dotenv from 'dotenv';
dotenv.config();

async function listModels() {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    console.error('Error: GEMINI_API_KEY not found in .env file');
    return;
  }

  console.log('API Key:', apiKey ? `${apiKey.substring(0, 10)}...` : 'NOT FOUND');
  console.log('\nFetching available models...\n');

  try {
    // Use the REST API to list models
    const url = `https://generativelanguage.googleapis.com/v1/models?key=${apiKey}`;

    const response = await fetch(url);

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Error: ${response.status} ${response.statusText}`);
      console.error('Response:', errorText);
      return;
    }

    const data = await response.json();

    if (!data.models || data.models.length === 0) {
      console.log('No models found.');
      return;
    }

    console.log(`Found ${data.models.length} models:\n`);
    console.log('=' .repeat(80));

    for (const model of data.models) {
      console.log(`\nModel Name: ${model.name}`);
      console.log(`Display Name: ${model.displayName || 'N/A'}`);
      console.log(`Description: ${model.description || 'N/A'}`);
      console.log(`Supported Methods: ${model.supportedGenerationMethods?.join(', ') || 'N/A'}`);
      console.log(`Input Token Limit: ${model.inputTokenLimit || 'N/A'}`);
      console.log(`Output Token Limit: ${model.outputTokenLimit || 'N/A'}`);
      console.log('-'.repeat(80));
    }

    // Find models that support generateContent
    console.log('\n\nModels supporting generateContent:');
    console.log('=' .repeat(80));
    const generateContentModels = data.models.filter(m =>
      m.supportedGenerationMethods?.includes('generateContent')
    );

    if (generateContentModels.length > 0) {
      generateContentModels.forEach(m => {
        console.log(`✓ ${m.name}`);
      });
    } else {
      console.log('No models support generateContent');
    }

  } catch (error) {
    console.error('Error fetching models:', error.message);
  }
}

listModels().catch(console.error);

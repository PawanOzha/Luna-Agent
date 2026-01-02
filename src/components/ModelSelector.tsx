import React from 'react';
import { ChevronDown } from 'lucide-react';

interface ModelSelectorProps {
  selectedModel: string;
  onModelChange: (model: string) => void;
}

const models = [
  { id: 'gemini-3', name: 'Gemini 3' },
  { id: 'claude-4.5', name: 'Claude 4.5' },
  { id: 'chatgpt-5', name: 'ChatGPT 5' }
];

export default function ModelSelector({ selectedModel, onModelChange }: ModelSelectorProps) {
  const [isOpen, setIsOpen] = React.useState(false);

  const selectedModelName = models.find(m => m.id === selectedModel)?.name || 'Select Model';

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-md transition-all text-xs font-medium whitespace-nowrap"
        style={{
          backgroundColor: '#d8e2dc20',
          color: '#d8e2dc',
          border: '1px solid #d8e2dc30'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = '#d8e2dc30';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = '#d8e2dc20';
        }}
      >
        <span>{selectedModelName}</span>
        <ChevronDown
          size={14}
          style={{
            color: '#d8e2dc',
            transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.2s'
          }}
        />
      </button>

      {isOpen && (
        <>
          {/* Backdrop to close dropdown */}
          <div
            className="fixed inset-0 z-10"
            onClick={() => setIsOpen(false)}
          />

          {/* Dropdown Menu */}
          <div
            className="absolute bottom-full left-0 mb-2 rounded-lg overflow-hidden shadow-2xl z-20"
            style={{
              backgroundColor: '#1a1818',
              border: '1px solid #d8e2dc30',
              minWidth: '150px'
            }}
          >
            {models.map((model) => (
              <button
                key={model.id}
                onClick={() => {
                  onModelChange(model.id);
                  setIsOpen(false);
                }}
                className="w-full px-4 py-2.5 text-left text-sm transition-colors"
                style={{
                  backgroundColor: selectedModel === model.id ? '#d8e2dc20' : 'transparent',
                  color: '#d8e2dc',
                  borderBottom: '1px solid #d8e2dc10'
                }}
                onMouseEnter={(e) => {
                  if (selectedModel !== model.id) {
                    e.currentTarget.style.backgroundColor = '#d8e2dc10';
                  }
                }}
                onMouseLeave={(e) => {
                  if (selectedModel !== model.id) {
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }
                }}
              >
                {model.name}
                {selectedModel === model.id && (
                  <span className="ml-2 opacity-70">✓</span>
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

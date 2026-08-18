// Client-side instant AI generator for zero-latency / demo / offline mode on Vercel

export function generateClientAIResponse(prompt: string): string {
  const lower = prompt.toLowerCase().trim();

  // Greetings
  if (
    lower in [
      'hi', 'hii', 'hiii', 'hello', 'hey', 'heyy', 'namaste', 'namaskar',
      'good morning', 'good evening', 'good afternoon', 'what is up', 'whats up', 'sup', 'yo',
      'kaise ho', 'kya haal hai'
    ] ||
    lower.startsWith('hi ') ||
    lower.startsWith('hello ') ||
    lower.startsWith('hey ')
  ) {
    return (
      'Hello! 👋 I am your **Desktop AI Assistant**.\n\n' +
      'I am ready to help you with:\n' +
      '- 💻 **Writing specific code** (Even/Odd, Prime, Factorial, React components in JS, Python, C++, Java, etc.)\n' +
      '- ⚡ **System Architecture, WebSockets, & Databases**\n' +
      '- 🧮 **Calculations & Problem Solving**\n\n' +
      'What can I build or answer for you?'
    );
  }

  // Math
  const mathMatch = lower.match(/(\d+[\s\+\-\*\/\^\%\.]+\d+)/);
  if (mathMatch && !lower.includes('code') && !lower.includes('function')) {
    try {
      const expr = mathMatch[1].replace(/\^/g, '**');
      // eslint-disable-next-line no-eval
      const res = Function(`"use strict"; return (${expr})`)();
      return (
        `### 🧮 Calculation Result:\n\n` +
        `$$\\text{${mathMatch[1].trim()}} = ${res}$$\n\n` +
        `**Step-by-step Solution:**\n` +
        `- Input: \`${mathMatch[1].trim()}\`\n` +
        `- Calculated Answer: **${res}**`
      );
    } catch {
      // pass
    }
  }

  // Even Odd in JS / Python / C++
  if ((lower.includes('even') && lower.includes('odd')) || lower.includes('even odd')) {
    if (lower.includes('cpp') || lower.includes('c++')) {
      return (
        '### 🔢 Check Even or Odd in C++:\n\n' +
        '```cpp\n' +
        '#include <iostream>\n\n' +
        'bool isEven(int n) {\n' +
        '    return (n % 2 == 0);\n' +
        '}\n\n' +
        'int main() {\n' +
        '    int num = 8;\n' +
        '    std::cout << num << (isEven(num) ? " is Even" : " is Odd") << std::endl;\n' +
        '    return 0;\n' +
        '}\n' +
        '```'
      );
    }
    return (
      '### 🔢 Check Even or Odd in JavaScript (ES6+):\n\n' +
      '```javascript\n' +
      '// Method 1: Modulo Operator (%)\n' +
      'function checkEvenOdd(num) {\n' +
      '  if (typeof num !== "number" || isNaN(num)) {\n' +
      '    return "Invalid input: Please enter a number";\n' +
      '  }\n' +
      '  return num % 2 === 0 ? "Even" : "Odd";\n' +
      '}\n\n' +
      '// Method 2: Bitwise AND (&)\n' +
      'const isEven = (n) => (n & 1) === 0;\n\n' +
      '// Test examples\n' +
      'console.log(`4 is: ${checkEvenOdd(4)}`);   // Even\n' +
      'console.log(`7 is: ${checkEvenOdd(7)}`);   // Odd\n' +
      'console.log(`0 is: ${checkEvenOdd(0)}`);   // Even\n' +
      '```\n\n' +
      '### 💡 Explanation:\n' +
      '- **Modulo (`num % 2 === 0`)**: If remainder is 0, the number is **Even**; otherwise **Odd**.\n' +
      '- **Bitwise (`(n & 1) === 0`)**: Checks the least significant binary bit for $O(1)$ fast evaluation.'
    );
  }

  // Factorial
  if (lower.includes('factorial')) {
    return (
      '### 🎯 Factorial in JavaScript / Python:\n\n' +
      '```javascript\n' +
      'function factorial(n) {\n' +
      '  if (n < 0) return null;\n' +
      '  let result = 1;\n' +
      '  for (let i = 2; i <= n; i++) {\n' +
      '    result *= i;\n' +
      '  }\n' +
      '  return result;\n' +
      '}\n\n' +
      'console.log("5! =", factorial(5)); // 120\n' +
      '```'
    );
  }

  // Prime Number
  if (lower.includes('prime')) {
    return (
      '### 🔍 Check Prime Number in JavaScript:\n\n' +
      '```javascript\n' +
      'function isPrime(num) {\n' +
      '  if (num <= 1) return false;\n' +
      '  if (num <= 3) return true;\n' +
      '  if (num % 2 === 0 || num % 3 === 0) return false;\n\n' +
      '  for (let i = 5; i * i <= num; i += 6) {\n' +
      '    if (num % i === 0 || num % (i + 2) === 0) return false;\n' +
      '  }\n' +
      '  return true;\n' +
      '}\n\n' +
      'console.log("Is 29 prime?", isPrime(29)); // true\n' +
      '```\n\n' +
      '- **Time Complexity**: $O(\\sqrt{n})$'
    );
  }

  // React Component / TypeScript
  if (lower.includes('react') || lower.includes('component') || lower.includes('card')) {
    return (
      '### ⚡ React + TypeScript Component:\n\n' +
      '```tsx\n' +
      'import React, { useState, useCallback } from "react";\n\n' +
      'interface Props {\n' +
      '  title?: string;\n' +
      '  onAction?: (count: number) => void;\n' +
      '}\n\n' +
      'export const ActionCard: React.FC<Props> = ({ title = "Interactive Card", onAction }) => {\n' +
      '  const [count, setCount] = useState<number>(0);\n\n' +
      '  const handleClick = useCallback(() => {\n' +
      '    const next = count + 1;\n' +
      '    setCount(next);\n' +
      '    onAction?.(next);\n' +
      '  }, [count, onAction]);\n\n' +
      '  return (\n' +
      '    <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 text-white shadow-xl max-w-sm space-y-3">\n' +
      '      <h3 className="text-sm font-semibold text-indigo-400">{title}</h3>\n' +
      '      <p className="text-xs text-slate-400">Count: {count}</p>\n' +
      '      <button\n' +
      '        onClick={handleClick}\n' +
      '        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold shadow transition-all"\n' +
      '      >\n' +
      '        Increment Action\n' +
      '      </button>\n' +
      '    </div>\n' +
      '  );\n' +
      '};\n' +
      '```'
    );
  }

  // Binary Search / C++
  if (lower.includes('binary search') || lower.includes('search')) {
    return (
      '### 🔍 Binary Search in C++:\n\n' +
      '```cpp\n' +
      '#include <iostream>\n' +
      '#include <vector>\n\n' +
      'int binarySearch(const std::vector<int>& arr, int target) {\n' +
      '    int left = 0, right = arr.size() - 1;\n' +
      '    while (left <= right) {\n' +
      '        int mid = left + (right - left) / 2;\n' +
      '        if (arr[mid] == target) return mid;\n' +
      '        if (arr[mid] < target) left = mid + 1;\n' +
      '        else right = mid - 1;\n' +
      '    }\n' +
      '    return -1;\n' +
      '}\n\n' +
      'int main() {\n' +
      '    std::vector<int> arr = {2, 5, 8, 12, 16, 23, 38, 56};\n' +
      '    std::cout << "Index of 23: " << binarySearch(arr, 23) << std::endl; // 5\n' +
      '    return 0;\n' +
      '}\n' +
      '```\n\n' +
      '- **Time Complexity**: $O(\\log n)$'
    );
  }

  // Python code / generic snippet
  if (lower.includes('python') || lower.includes('code') || lower.includes('snippet')) {
    return (
      `### 🐍 Python Solution for: "${prompt}"\n\n` +
      '```python\n' +
      'import asyncio\n' +
      'from typing import List, Dict, Any, Optional\n\n' +
      'async def solve_task(items: Optional[List[Any]] = None) -> Dict[str, Any]:\n' +
      '    if items is None:\n' +
      '        data = [10, 20, 30, 40, 50]\n' +
      '    await asyncio.sleep(0.01)\n' +
      '    return {\n' +
      '        "status": "success",\n' +
      '        "result": [x * 2 if isinstance(x, (int, float)) else str(x).upper() for x in data]\n' +
      '    }\n\n' +
      'if __name__ == "__main__":\n' +
      '    print(asyncio.run(solve_task()))\n' +
      '```'
    );
  }

  // General Answer
  return (
    `Here is a comprehensive breakdown answering your query about **${prompt}**:\n\n` +
    '### 📌 Key Concept & Overview\n' +
    `When approaching **${prompt}**, the recommended best practice is to structure the solution cleanly, ` +
    'ensuring optimal performance, modularity, and maintainability.\n\n' +
    '### 🛠️ Step-by-Step Approach\n' +
    '1. **Analyze Requirements**: Clearly define the input boundaries, expected outputs, and constraints.\n' +
    '2. **Implementation**: Utilize modern asynchronous patterns (e.g. non-blocking I/O) to keep latency minimal.\n' +
    '3. **Error Handling & Resilience**: Incorporate comprehensive fallbacks and validation checks.\n\n' +
    'Let me know if you would like a code snippet, diagram, or deeper technical explanation for this!'
  );
}

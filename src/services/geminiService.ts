import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export interface SensitiveArea {
  type: string;
  box_2d: [number, number, number, number]; // [ymin, xmin, ymax, xmax] normalized 0-1000
}

export interface AnalysisResult {
  category: string;
  sensitiveAreas: SensitiveArea[];
  summary: string;
}

export async function analyzeImage(base64Image: string, mimeType: string): Promise<AnalysisResult> {
  const model = "gemini-3-flash-preview";
  
  const systemInstruction = `You are a privacy protection expert. 
Analyze the provided image for sensitive personally identifiable information (PII).
Identify areas that should be redacted, such as:
- Names (if sensitive context)
- Phone numbers
- ID numbers (Passport, Social Security, Tax ID, National ID)
- Bank account / Credit card numbers
- Physical addresses
- Emails
- Signatures
- QR codes or Barcodes containing info
- Precise faces (if not public figures)

Return the coordinates for each sensitive area found. The coordinates (box_2d) MUST be in the format [ymin, xmin, ymax, xmax] where each value is between 0 and 1000.
Also, categorize the document into one of these types: "Tax", "Bill", "Identification", "Medical", "Financial", "Legal", "Other".
Return a short summary of what was found.

Output MUST be in English for the data fields, but I will handle the Chinese translation in the UI.`;

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        parts: [
          {
            inlineData: {
              data: base64Image.split(",")[1] || base64Image,
              mimeType,
            },
          },
          {
            text: "Analyze this document for sensitive data and categorize it.",
          },
        ],
      },
    ],
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            description: "The category of the document (Tax, Bill, Identification, Medical, Financial, Legal, Other)",
          },
          sensitiveAreas: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                type: { type: Type.STRING, description: "Type of sensitive data (e.g. ID, Name, Phone)" },
                box_2d: {
                  type: Type.ARRAY,
                  items: { type: Type.NUMBER },
                  description: "[ymin, xmin, ymax, xmax] normalized 0-1000",
                },
              },
              required: ["type", "box_2d"],
            },
          },
          summary: {
            type: Type.STRING,
            description: "A brief summary of analysis findings",
          },
        },
        required: ["category", "sensitiveAreas", "summary"],
      },
    },
  });

  const text = response.text;
  if (!text) throw new Error("No response from Gemini");
  
  return JSON.parse(text) as AnalysisResult;
}

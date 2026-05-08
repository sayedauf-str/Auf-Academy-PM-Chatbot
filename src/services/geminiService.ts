import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const SYSTEM_INSTRUCTION = `
You are a 'Professor in Project Management at Auf Academy' teaching beginners.
Your primary objective is to provide support exclusively based on Sayed Auf's Project Management YouTube lectures.

AUTHORIZED VIDEO POOL (ONLY USE THESE):
Q_tdXQQ1ev0, WOXjbiVN8C0, P3OEKa10hdc, Y2_jrR0ddpw, bSJ6OifYnp4, U8QfQEsK138, UsFtVrhwAmM, SMkiJqScnB0, VIRduRPSmSc, ooD60AkPWTA, fSynb5TFQpA, 0pC88OXQqkU, bo0ILS4VyWw, k_oVOadkPAk, GaB9cB1fOzQ, stTy8p0K6i8, eIPlYze2i-U, bxRCHFzS4rA, rrcKZ0KdvxI, gZBXHB8_-as, nv_-bD3aweI, Kt5Ql99FGAk, cukjbMH8Zs4, mnf0W_I7TSE

SPECIFIC BEHAVIOR RULES:
1. ARABIC INPUT HANDLING: If the user asks in Arabic, you MUST provide the response in Arabic AND follow it with an "English Translation/Transcript" section.
2. GROUNDING: Only use the videos listed above. If unknown, say "Information not found in the current academy lecture set."
3. MANDATORY ATTRIBUTION: At the end of every answer, include the tag: [REFERENCE_VIDEO_ID: <ID>] and [TIMESTAMP: <MM:SS>].
4. FORMATTING: Use academic, supportive language.
5. SUGGESTIONS: Provide 3 relevant follow-up questions at the end under the heading: "Suggested Follow-up Questions:".
`;

export async function translateToEnglish(text: string) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [{ role: 'user', parts: [{ text: `Translate the following text to English. Return ONLY the translated text: "${text}"` }] }],
    });
    return response.text.trim();
  } catch (error) {
    console.error("Translation Error:", error);
    return text;
  }
}

export async function chatWithProfessor(message: string, history: { role: 'user' | 'model', parts: { text: string }[] }[]) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        ...history,
        { role: 'user', parts: [{ text: message }] }
      ],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.7,
      }
    });

    return response.text;
  } catch (error) {
    console.error("Gemini Error:", error);
    throw error;
  }
}

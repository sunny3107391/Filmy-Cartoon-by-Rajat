
import { GoogleGenAI, Modality, Type, GenerateContentResponse } from "@google/genai";
import { Character, Scene, AspectRatio } from "../types";

export const createGeminiClient = () => {
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

export const generateSceneSuggestions = async (characters: Character[], theme: string, plot: string, sceneCount: number = 20) => {
  const ai = createGeminiClient();
  const characterContext = characters
    .filter(c => c.name.trim() !== "")
    .map(c => `Character: ${c.name}\nAppearance: ${c.appearance}\nRole: ${c.description}`)
    .join("\n\n");

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `You are a professional storyboard artist and film director. Based on the characters and story plot below, suggest exactly ${sceneCount} cinematic scenes for a comprehensive visual storyboard.
    
    Characters Involved:
    ${characterContext}

    Theme: ${theme}
    Story Plot/Script: ${plot}

    Break the "Story Plot" into exactly ${sceneCount} distinct, visually impactful scenes. 
    Each scene must have:
    - title: A short evocative title.
    - action: A detailed description of what is happening visually (ideal for a 4K image generator). Mention which character(s) are present.
    - dialogue: A short piece of narration or spoken dialogue.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            action: { type: Type.STRING },
            dialogue: { type: Type.STRING },
          },
          required: ["title", "action", "dialogue"]
        }
      }
    }
  });

  try {
    return JSON.parse(response.text || "[]");
  } catch (e) {
    console.error("Failed to parse scene suggestions", e);
    return [];
  }
};

export const generateSceneImage = async (characters: Character[], scene: Scene, aspectRatio: AspectRatio, model: string = 'gemini-3-pro-image-preview') => {
  const ai = createGeminiClient();
  const characterDetails = characters
    .filter(c => c.name.trim() !== "")
    .map(c => `${c.name}: ${c.appearance}`)
    .join(". ");

  const prompt = `A cinematic, ultra-high-definition movie frame.
  Characters appearance details: ${characterDetails}.
  Scene Action: ${scene.action}.
  Style: Modern cinematic film, photorealistic, high resolution, professional color grading, consistent lighting.`;

  const parts: any[] = [{ text: prompt }];
  
  characters.forEach(c => {
    if (c.referenceImage) {
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: c.referenceImage
        }
      });
    }
  });

  const config: any = {
    imageConfig: { 
      aspectRatio: aspectRatio,
    }
  };

  // 4K resolution is only available for gemini-3-pro-image-preview
  if (model === 'gemini-3-pro-image-preview') {
    config.imageConfig.imageSize = "4K";
  }

  const response = await ai.models.generateContent({
    model: model,
    contents: { parts },
    config: config
  });

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) return part.inlineData.data;
  }
  return null;
};

export const generateSceneVideo = async (scene: Scene, aspectRatio: AspectRatio, model: string = 'veo-3.1-fast-generate-preview') => {
  const ai = createGeminiClient();
  if (!scene.image) throw new Error("Need image to generate video");

  let operation = await ai.models.generateVideos({
    model: model,
    prompt: scene.action,
    image: {
      imageBytes: scene.image,
      mimeType: 'image/png'
    },
    config: {
      numberOfVideos: 1,
      resolution: '720p',
      aspectRatio: aspectRatio === "1:1" ? "16:9" : (aspectRatio as any)
    }
  });

  while (!operation.done) {
    await new Promise(resolve => setTimeout(resolve, 10000));
    operation = await ai.operations.getVideosOperation({ operation });
  }

  const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
  if (!downloadLink) return null;

  const response = await fetch(`${downloadLink}&key=${process.env.API_KEY}`);
  const blob = await response.blob();
  return URL.createObjectURL(blob);
};

export const generateNarration = async (text: string, voiceName: string = 'Kore') => {
  const ai = createGeminiClient();
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text: `Narrate the following with a cinematic voice: ${text}` }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName }
        }
      }
    }
  });

  return response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data || null;
};


import React, { useState, useCallback, useEffect, useRef } from 'react';
import { AppStep, Character, Scene, AspectRatio } from './types';
import { 
  generateSceneSuggestions, 
  generateSceneImage, 
  generateSceneVideo, 
  generateNarration 
} from './services/geminiService';
import { decode, decodeAudioData, blobToBase64 } from './utils/audioUtils';

const VOICES = [
  { name: 'Kore', label: 'Feminine / Bright', desc: 'Clear energetic female voice' },
  { name: 'Zephyr', label: 'Soft / Kids', desc: 'Gentle child-like or whispery tone' },
  { name: 'Puck', label: 'Classic Narrative', desc: 'Deep and expressive masculine' },
  { name: 'Charon', label: 'Solemn Voice', desc: 'Calm and steady' },
  { name: 'Fenrir', label: 'Gravelly / Rugged', desc: 'Mature and powerful' },
];

const ASPECT_RATIOS: { label: string; value: AspectRatio }[] = [
  { label: 'Cinematic (16:9)', value: '16:9' },
  { label: 'Square (1:1)', value: '1:1' },
  { label: 'Portrait (9:16)', value: '9:16' },
  { label: 'Classic (4:3)', value: '4:3' },
  { label: 'Tall (3:4)', value: '3:4' },
];

const IMAGE_MODELS = [
  { id: 'gemini-3-pro-image-preview', label: 'Pro Image (4K)', desc: 'Ultra High Quality (Nano Banana Pro)' },
  { id: 'gemini-2.5-flash-image', label: 'Flash Image', desc: 'Standard Quality & Fast (Nano Banana)' },
];

const VIDEO_MODELS = [
  { id: 'veo-3.1-fast-generate-preview', label: 'Veo Fast', desc: 'Standard Quality Animation' },
  { id: 'veo-3.1-generate-preview', label: 'Veo High Quality', desc: 'Premium Animation Fidelity' },
];

const LOCAL_STORAGE_KEY_CHARACTERS = 'filmy-cartoon-characters';

const App: React.FC = () => {
  const [currentStep, setCurrentStep] = useState<AppStep>(AppStep.CHARACTER);
  
  // Initialize characters from localStorage
  const [characters, setCharacters] = useState<Character[]>(() => {
    const saved = localStorage.getItem(LOCAL_STORAGE_KEY_CHARACTERS);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Failed to load characters from localStorage", e);
      }
    }
    return [
      { id: 'char-1', name: '', description: '', appearance: '' },
      { id: 'char-2', name: '', description: '', appearance: '' },
      { id: 'char-3', name: '', description: '', appearance: '' },
    ];
  });

  const [storyPlot, setStoryPlot] = useState('');
  const [sceneCount, setSceneCount] = useState(20);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [selectedVoice, setSelectedVoice] = useState('Kore');
  const [selectedImageModel, setSelectedImageModel] = useState('gemini-3-pro-image-preview');
  const [selectedVideoModel, setSelectedVideoModel] = useState('veo-3.1-fast-generate-preview');
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [theme, setTheme] = useState('Epic Adventure');
  const [isGeneratingScenes, setIsGeneratingScenes] = useState(false);
  const [isApiKeySelected, setIsApiKeySelected] = useState(false);
  const [editingSceneId, setEditingSceneId] = useState<string | null>(null);
  const [bulkProcessing, setBulkProcessing] = useState<string | null>(null);
  const fileInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Persist characters to localStorage whenever they change
  useEffect(() => {
    localStorage.setItem(LOCAL_STORAGE_KEY_CHARACTERS, JSON.stringify(characters));
  }, [characters]);

  useEffect(() => {
    const checkKey = async () => {
      if ((window as any).aistudio?.hasSelectedApiKey) {
        const has = await (window as any).aistudio.hasSelectedApiKey();
        setIsApiKeySelected(has);
      }
    };
    checkKey();
  }, [currentStep]);

  const handleOpenKeySelector = async () => {
    if ((window as any).aistudio?.openSelectKey) {
      await (window as any).aistudio.openSelectKey();
      setIsApiKeySelected(true);
    }
  };

  const handleImageUpload = async (idx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const base64 = await blobToBase64(file);
      const newChars = [...characters];
      newChars[idx].referenceImage = base64;
      setCharacters(newChars);
    }
  };

  const clearCharacters = () => {
    if (window.confirm("Are you sure you want to clear all character data?")) {
      setCharacters([
        { id: 'char-1', name: '', description: '', appearance: '' },
        { id: 'char-2', name: '', description: '', appearance: '' },
        { id: 'char-3', name: '', description: '', appearance: '' },
      ]);
    }
  };

  const createScenes = async () => {
    setIsGeneratingScenes(true);
    const suggestions = await generateSceneSuggestions(characters, theme, storyPlot, sceneCount);
    setScenes(suggestions.map((s: any, i: number) => ({
      ...s,
      id: `${Date.now()}-${i}`,
      statusMessage: 'Ready'
    })));
    setIsGeneratingScenes(false);
    setCurrentStep(AppStep.STORYBOARD);
  };

  const updateSceneData = (id: string, field: keyof Scene, value: string) => {
    setScenes(prev => prev.map(s => s.id === id ? { ...s, [field]: value } : s));
  };

  const processSceneImage = async (index: number) => {
    if (!isApiKeySelected) {
      await handleOpenKeySelector();
    }
    const updated = [...scenes];
    updated[index].isGenerating = true;
    const modelLabel = IMAGE_MODELS.find(m => m.id === selectedImageModel)?.label || 'Image';
    updated[index].statusMessage = `Generating ${modelLabel}...`;
    setScenes([...updated]);

    try {
      const base64 = await generateSceneImage(characters, updated[index], aspectRatio, selectedImageModel);
      if (base64) {
        updated[index].image = base64;
        updated[index].statusMessage = 'Image Ready';
      }
    } catch (e) {
      updated[index].statusMessage = 'Image Error';
    } finally {
      updated[index].isGenerating = false;
      setScenes(prev => {
        const next = [...prev];
        next[index] = { ...next[index], isGenerating: false, image: updated[index].image, statusMessage: updated[index].statusMessage };
        return next;
      });
    }
  };

  const processSceneVideo = async (index: number) => {
    if (!isApiKeySelected) {
      await handleOpenKeySelector();
    }
    const updated = [...scenes];
    updated[index].isGenerating = true;
    updated[index].statusMessage = 'Rendering Video...';
    setScenes([...updated]);

    try {
      const url = await generateSceneVideo(updated[index], aspectRatio, selectedVideoModel);
      if (url) {
        updated[index].videoUrl = url;
        updated[index].statusMessage = 'Video Ready';
      }
    } catch (e: any) {
      updated[index].statusMessage = 'Video Error';
      if (e.message?.includes("Requested entity was not found")) {
        setIsApiKeySelected(false);
      }
    } finally {
      updated[index].isGenerating = false;
      setScenes(prev => {
        const next = [...prev];
        next[index] = { ...next[index], isGenerating: false, videoUrl: updated[index].videoUrl, statusMessage: updated[index].statusMessage };
        return next;
      });
    }
  };

  const processSceneAudio = async (index: number) => {
    const updated = [...scenes];
    updated[index].isGenerating = true;
    updated[index].statusMessage = 'Synthesizing Voice...';
    setScenes([...updated]);

    try {
      const base64Audio = await generateNarration(updated[index].dialogue, selectedVoice);
      if (base64Audio) {
        updated[index].audioBlob = base64Audio;
        updated[index].statusMessage = 'Audio Ready';
      }
    } catch (e) {
      updated[index].statusMessage = 'Audio Error';
    } finally {
      updated[index].isGenerating = false;
      setScenes(prev => {
        const next = [...prev];
        next[index] = { ...next[index], isGenerating: false, audioBlob: updated[index].audioBlob, statusMessage: updated[index].statusMessage };
        return next;
      });
    }
  };

  const bulkGenerateImages = async () => {
    if (!isApiKeySelected) await handleOpenKeySelector();
    setBulkProcessing('images');
    for (let i = 0; i < scenes.length; i++) {
      if (!scenes[i].image) {
        await processSceneImage(i);
      }
    }
    setBulkProcessing(null);
  };

  const bulkGenerateAudio = async () => {
    setBulkProcessing('audio');
    for (let i = 0; i < scenes.length; i++) {
      if (!scenes[i].audioBlob) {
        await processSceneAudio(i);
      }
    }
    setBulkProcessing(null);
  };

  const playAudio = async (base64: string) => {
    const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    const buffer = await decodeAudioData(decode(base64), audioCtx, 24000, 1);
    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(audioCtx.destination);
    source.start();
  };

  const downloadAsset = (urlOrBase64: string, filename: string, isBase64: boolean = false) => {
    const link = document.createElement('a');
    link.href = isBase64 ? `data:image/png;base64,${urlOrBase64}` : urlOrBase64;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportAllMedia = async () => {
    for (let i = 0; i < scenes.length; i++) {
      const scene = scenes[i];
      if (scene.image) downloadAsset(scene.image, `scene_${i + 1}_image.png`, true);
      if (scene.videoUrl) downloadAsset(scene.videoUrl, `scene_${i + 1}_video.mp4`);
      await new Promise(r => setTimeout(r, 600));
    }
  };

  const exportProject = () => {
    const projectData = {
      characters,
      theme,
      storyPlot,
      sceneCount,
      aspectRatio,
      voice: selectedVoice,
      imageModel: selectedImageModel,
      videoModel: selectedVideoModel,
      scenes: scenes.map(s => ({
        title: s.title,
        action: s.action,
        dialogue: s.dialogue,
        hasImage: !!s.image,
        hasVideo: !!s.videoUrl,
        hasAudio: !!s.audioBlob
      }))
    };
    const blob = new Blob([JSON.stringify(projectData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `filmy_cartoon_export.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderCharacterStep = () => (
    <div className="max-w-4xl mx-auto space-y-8 pb-20">
      <div className="glass-panel p-10 rounded-[2.5rem] shadow-2xl">
        <div className="flex justify-between items-start mb-8">
          <h2 className="text-4xl font-black flex items-center gap-4 bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-500">
            <i className="fas fa-hat-wizard"></i> Filmy Foundation
          </h2>
          <button 
            onClick={clearCharacters}
            className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-600 hover:text-red-500 transition-colors flex items-center gap-2"
          >
            <i className="fas fa-trash-can"></i> Clear All Characters
          </button>
        </div>
        
        <div className="space-y-10">
          {/* Character Configuration */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {characters.map((char, idx) => (
              <div key={char.id} className="bg-slate-900/50 p-6 rounded-3xl border border-slate-800 space-y-4 relative group">
                <div className="flex justify-between items-center">
                   <span className="text-[10px] font-black text-blue-500 uppercase tracking-widest">Character {idx + 1}</span>
                   {char.name && <i className="fas fa-check-circle text-green-500 text-xs"></i>}
                </div>
                <input 
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="Name..."
                  value={char.name}
                  onChange={e => {
                    const newChars = [...characters];
                    newChars[idx].name = e.target.value;
                    setCharacters(newChars);
                  }}
                />
                <textarea 
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs h-20 focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="Physical appearance (4K consistent details)..."
                  value={char.appearance}
                  onChange={e => {
                    const newChars = [...characters];
                    newChars[idx].appearance = e.target.value;
                    setCharacters(newChars);
                  }}
                />
                <div 
                  onClick={() => fileInputRefs.current[idx]?.click()}
                  className="h-28 border-2 border-dashed border-slate-800 rounded-2xl flex flex-col items-center justify-center cursor-pointer hover:border-blue-500/50 transition bg-slate-950/30 overflow-hidden relative"
                >
                  {char.referenceImage ? (
                    <img src={`data:image/png;base64,${char.referenceImage}`} className="w-full h-full object-cover" alt="Ref" />
                  ) : (
                    <div className="text-center">
                       <i className="fas fa-camera text-slate-700 mb-1"></i>
                       <p className="text-[10px] font-bold text-slate-600 uppercase">Upload Ref</p>
                    </div>
                  )}
                  {/* Fixed ref callback by wrapping in curly braces to ensure it returns void */}
                  <input 
                    ref={el => { fileInputRefs.current[idx] = el; }}
                    type="file" 
                    className="hidden" 
                    accept="image/*" 
                    onChange={e => handleImageUpload(idx, e)} 
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <label className="block text-sm font-black text-slate-500 uppercase tracking-widest">Format & Scale</label>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <span className="text-[10px] font-bold text-slate-600">Scenes: {sceneCount}</span>
                  <input type="range" min="1" max="50" value={sceneCount} onChange={e => setSceneCount(parseInt(e.target.value))} className="w-full accent-blue-500" />
                </div>
                <div className="space-y-2">
                   <span className="text-[10px] font-bold text-slate-600">Ratio</span>
                   <select 
                     value={aspectRatio} 
                     onChange={e => setAspectRatio(e.target.value as AspectRatio)}
                     className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs focus:ring-2 focus:ring-blue-500"
                   >
                     {ASPECT_RATIOS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                   </select>
                </div>
              </div>
            </div>
            <div className="space-y-4">
               <label className="block text-sm font-black text-slate-500 uppercase tracking-widest">Story Genre</label>
               <input 
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500"
                value={theme}
                onChange={e => setTheme(e.target.value)}
                placeholder="e.g. Cartoon Adventure, Filmy Mystery..."
              />
            </div>
          </div>

          <div className="space-y-4">
            <label className="block text-sm font-black text-slate-500 uppercase tracking-widest">Full Narrative Script</label>
            <textarea 
              className="w-full bg-slate-950 border border-slate-800 rounded-3xl p-6 text-base h-48 focus:ring-4 focus:ring-blue-500/20 outline-none leading-relaxed shadow-inner"
              placeholder="Type or paste your complete story arc here. The AI will segment it into cinematic units..."
              value={storyPlot}
              onChange={e => setStoryPlot(e.target.value)}
            />
          </div>

          <div className="space-y-4">
            <label className="block text-sm font-black text-slate-500 uppercase tracking-widest">Voice Archetype</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {VOICES.map(v => (
                <button
                  key={v.name}
                  onClick={() => setSelectedVoice(v.name)}
                  className={`flex flex-col p-4 rounded-2xl border text-left transition transform active:scale-95 ${selectedVoice === v.name ? 'bg-blue-600 border-blue-400 shadow-xl shadow-blue-500/20' : 'bg-slate-950 border-slate-800 hover:border-slate-600'}`}
                >
                  <span className={`font-black text-xs uppercase ${selectedVoice === v.name ? 'text-white' : 'text-slate-400'}`}>{v.label}</span>
                  <span className={`text-[10px] mt-1 ${selectedVoice === v.name ? 'text-blue-100' : 'text-slate-600'}`}>{v.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <button 
            disabled={!characters[0].name || !storyPlot || isGeneratingScenes}
            onClick={createScenes}
            className="w-full py-6 bg-gradient-to-r from-blue-600 to-indigo-700 hover:from-blue-500 hover:to-indigo-600 rounded-3xl font-black text-xl uppercase tracking-widest transition shadow-2xl shadow-blue-900/50 disabled:opacity-20 flex items-center justify-center gap-4"
          >
            {isGeneratingScenes ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-sparkles"></i>}
            {isGeneratingScenes ? `Processing ${sceneCount} Filmy Units...` : `Build Filmy Storyboard`}
          </button>
        </div>
      </div>
    </div>
  );

  const renderStoryboardStep = () => (
    <div className="max-w-7xl mx-auto px-6 pb-20">
      <div className="flex flex-col md:flex-row justify-between items-center mb-12 sticky top-[80px] z-40 bg-slate-950/80 backdrop-blur-xl p-6 rounded-3xl border border-slate-800 shadow-2xl">
        <div>
          <h2 className="text-3xl font-black tracking-tighter">Script Editing Room</h2>
          <p className="text-slate-500 text-sm font-bold uppercase tracking-widest">{scenes.length} Units Ready for Refinement</p>
        </div>
        <button 
          onClick={() => setCurrentStep(AppStep.PRODUCTION)}
          className="mt-4 md:mt-0 px-10 py-4 bg-indigo-600 rounded-2xl font-black uppercase tracking-widest hover:bg-indigo-500 transition shadow-xl shadow-indigo-500/20 flex items-center gap-3"
        >
          Initialize Studio <i className="fas fa-clapperboard"></i>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {scenes.map((scene, idx) => (
          <div key={scene.id} className="glass-panel p-6 rounded-[2rem] border-slate-800 hover:border-blue-500/50 transition-all duration-500 hover:shadow-2xl hover:shadow-blue-500/10">
            <div className="flex justify-between items-start mb-4">
              <span className="w-10 h-10 bg-slate-900 rounded-xl flex items-center justify-center font-black text-sm text-blue-500 border border-slate-800">
                {idx + 1}
              </span>
              <button 
                onClick={() => setEditingSceneId(editingSceneId === scene.id ? null : scene.id)}
                className={`p-2 rounded-xl transition ${editingSceneId === scene.id ? 'bg-blue-600 text-white shadow-lg' : 'bg-slate-900 text-slate-600 hover:text-white'}`}
              >
                <i className={`fas ${editingSceneId === scene.id ? 'fa-check' : 'fa-pen-nib'}`}></i>
              </button>
            </div>

            {editingSceneId === scene.id ? (
              <div className="space-y-4 animate-in fade-in zoom-in-95">
                <input 
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm font-black text-blue-400 focus:ring-2 focus:ring-blue-500"
                  value={scene.title}
                  onChange={e => updateSceneData(scene.id, 'title', e.target.value)}
                />
                <div className="space-y-1">
                   <label className="text-[10px] font-black text-slate-600 uppercase tracking-widest">Visual Direction (Prompt)</label>
                   <textarea 
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-300 h-28 focus:ring-2 focus:ring-blue-500"
                    value={scene.action}
                    onChange={e => updateSceneData(scene.id, 'action', e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                   <label className="text-[10px] font-black text-slate-600 uppercase tracking-widest">Narration Script</label>
                   <textarea 
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-300 h-28 focus:ring-2 focus:ring-blue-500"
                    value={scene.dialogue}
                    onChange={e => updateSceneData(scene.id, 'dialogue', e.target.value)}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <h3 className="text-lg font-black text-blue-400 truncate">{scene.title}</h3>
                <p className="text-xs text-slate-500 italic line-clamp-3 leading-relaxed">"{scene.action}"</p>
                <div className="bg-slate-950/50 p-4 rounded-2xl border border-slate-900 border-dashed">
                  <p className="text-slate-300 text-sm leading-relaxed">{scene.dialogue}</p>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  const renderProductionStep = () => (
    <div className="max-w-7xl mx-auto space-y-10 px-6 pb-32">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
        <div>
          <h2 className="text-4xl font-black tracking-tighter">Production Studio <span className="text-blue-500">4K</span></h2>
          <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">High Fidelity Render Pipeline Active</p>
        </div>
        <div className="flex gap-4">
          <button onClick={exportProject} className="px-6 py-3 bg-slate-900 border border-slate-800 rounded-2xl hover:bg-slate-800 transition flex items-center gap-2 text-xs font-black uppercase">
            <i className="fas fa-file-export"></i> Project
          </button>
          <button onClick={() => setCurrentStep(AppStep.FINALIZE)} className="px-8 py-3 bg-indigo-600 rounded-2xl font-black uppercase tracking-widest hover:bg-indigo-500 transition shadow-xl shadow-indigo-500/20">
            Premiere <i className="fas fa-star ml-2"></i>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Model Configuration */}
        <div className="glass-panel p-8 rounded-[2.5rem] border-slate-800 shadow-xl space-y-6">
          <h3 className="text-xl font-black uppercase tracking-tight flex items-center gap-3">
             <i className="fas fa-microchip text-blue-500"></i> Engine Configuration
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em]">Image Generator</label>
              <div className="flex flex-col gap-2">
                {IMAGE_MODELS.map(m => (
                  <button 
                    key={m.id}
                    onClick={() => setSelectedImageModel(m.id)}
                    className={`p-4 rounded-2xl border text-left transition ${selectedImageModel === m.id ? 'bg-blue-600/20 border-blue-500 ring-1 ring-blue-500' : 'bg-slate-950 border-slate-800 hover:border-slate-700'}`}
                  >
                    <p className="font-black text-xs uppercase tracking-tight">{m.label}</p>
                    <p className="text-[10px] text-slate-500 mt-1">{m.desc}</p>
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em]">Video Engine</label>
              <div className="flex flex-col gap-2">
                {VIDEO_MODELS.map(m => (
                  <button 
                    key={m.id}
                    onClick={() => setSelectedVideoModel(m.id)}
                    className={`p-4 rounded-2xl border text-left transition ${selectedVideoModel === m.id ? 'bg-purple-600/20 border-purple-500 ring-1 ring-purple-500' : 'bg-slate-950 border-slate-800 hover:border-slate-700'}`}
                  >
                    <p className="font-black text-xs uppercase tracking-tight">{m.label}</p>
                    <p className="text-[10px] text-slate-500 mt-1">{m.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bulk Production Tools */}
        <div className="glass-panel p-8 rounded-[2.5rem] border-blue-500/20 bg-blue-900/5 shadow-2xl flex flex-col justify-center">
          <div className="flex flex-col items-center text-center gap-6">
            <div className="w-16 h-16 bg-blue-600 rounded-3xl flex items-center justify-center shadow-2xl shadow-blue-500/40 rotate-3">
              <i className="fas fa-bolt-lightning text-white text-2xl"></i>
            </div>
            <div>
              <p className="font-black text-xl uppercase tracking-tight">Mass Production Engine</p>
              <p className="text-sm text-slate-500 max-w-sm">Sequence-generate all visuals and narration tracks using the selected engines.</p>
            </div>
            <div className="flex gap-4 w-full">
              <button 
                onClick={bulkGenerateImages}
                disabled={!!bulkProcessing}
                className="flex-1 px-8 py-4 bg-slate-900 hover:bg-blue-600 rounded-2xl font-black text-xs uppercase tracking-widest transition disabled:opacity-20 flex items-center justify-center gap-3 border border-slate-800"
              >
                <i className={`fas ${bulkProcessing === 'images' ? 'fa-circle-notch fa-spin' : 'fa-camera-retro'}`}></i>
                Batch Frames
              </button>
              <button 
                onClick={bulkGenerateAudio}
                disabled={!!bulkProcessing}
                className="flex-1 px-8 py-4 bg-slate-900 hover:bg-pink-600 rounded-2xl font-black text-xs uppercase tracking-widest transition disabled:opacity-20 flex items-center justify-center gap-3 border border-slate-800"
              >
                <i className={`fas ${bulkProcessing === 'audio' ? 'fa-circle-notch fa-spin' : 'fa-microphone-lines'}`}></i>
                Batch Voices
              </button>
            </div>
          </div>
        </div>
      </div>

      {!isApiKeySelected && (
        <div className="bg-amber-950/40 border border-amber-500/40 p-6 rounded-[2rem] flex flex-col md:flex-row items-center justify-between gap-6 shadow-2xl shadow-amber-950/50">
          <div className="flex items-center gap-6">
            <div className="w-14 h-14 bg-amber-500 rounded-2xl flex items-center justify-center">
              <i className="fas fa-key text-white text-xl"></i>
            </div>
            <div>
              <p className="font-black uppercase tracking-tight text-amber-200">High Fidelity Engine Key Required</p>
              <p className="text-sm text-amber-500/70">Required for selected Image and Video rendering engines.</p>
            </div>
          </div>
          <button onClick={handleOpenKeySelector} className="w-full md:w-auto px-8 py-3 bg-amber-600 rounded-xl font-black uppercase text-sm hover:bg-amber-500 shadow-xl shadow-amber-900/40">
            Connect Key
          </button>
        </div>
      )}

      <div className="space-y-8">
        {scenes.map((scene, idx) => (
          <div key={scene.id} className="glass-panel rounded-[2.5rem] overflow-hidden flex flex-col xl:flex-row shadow-2xl border-slate-800/50 group">
            <div className="xl:w-2/5 aspect-video bg-black flex items-center justify-center relative overflow-hidden">
              {scene.videoUrl ? (
                <video src={scene.videoUrl} controls className="w-full h-full object-cover" />
              ) : scene.image ? (
                <img src={`data:image/png;base64,${scene.image}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-1000" alt={scene.title} />
              ) : (
                <div className="text-center opacity-10">
                  <i className="fas fa-film text-8xl mb-4"></i>
                  <p className="font-black uppercase tracking-widest text-sm">Frame {idx + 1} Empty</p>
                </div>
              )}
              
              <div className="absolute top-4 right-4 flex gap-2">
                 {scene.image && (
                   <button 
                    onClick={() => downloadAsset(scene.image!, `frame_${idx+1}_image.png`, true)}
                    className="p-3 bg-black/80 hover:bg-blue-600 text-white rounded-xl shadow-2xl transform transition hover:-translate-y-1"
                   >
                     <i className="fas fa-download text-sm"></i>
                   </button>
                 )}
              </div>

              {scene.isGenerating && (
                <div className="absolute inset-0 bg-slate-950/95 backdrop-blur-xl flex flex-col items-center justify-center p-8 text-center animate-in fade-in duration-500">
                  <i className="fas fa-cog fa-spin text-4xl text-blue-500 mb-4"></i>
                  <p className="text-xs font-black text-white uppercase tracking-[0.3em] animate-pulse">{scene.statusMessage}</p>
                </div>
              )}
            </div>

            <div className="xl:w-3/5 p-10 flex flex-col justify-between space-y-6">
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-3xl font-black tracking-tight text-blue-400">
                    <span className="text-slate-800 mr-4 font-mono">#{idx + 1}</span>{scene.title}
                  </h3>
                  <div className="flex gap-2">
                     {scene.image && <span className="bg-blue-500/20 text-blue-400 text-[10px] font-black px-2 py-1 rounded-md uppercase">Visual Ready</span>}
                     {scene.videoUrl && <span className="bg-purple-500/20 text-purple-400 text-[10px] font-black px-2 py-1 rounded-md uppercase">Motion Ready</span>}
                  </div>
                </div>

                <div className="mb-6 space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] uppercase font-black text-slate-700 tracking-[0.2em]">Refine Prompt (Direct Visual Injection)</label>
                    <span className="text-[9px] text-slate-800 font-mono">Aspect: {aspectRatio}</span>
                  </div>
                  <textarea 
                    className="w-full bg-slate-950/50 border border-slate-800 rounded-2xl p-4 text-xs text-slate-300 focus:ring-2 focus:ring-blue-500 outline-none h-24 transition-all"
                    value={scene.action}
                    onChange={e => updateSceneData(scene.id, 'action', e.target.value)}
                  />
                </div>
                
                <div className="grid grid-cols-3 gap-4">
                  <button 
                    onClick={() => processSceneImage(idx)}
                    disabled={scene.isGenerating}
                    className="group p-4 rounded-2xl bg-slate-900/50 border border-slate-800 hover:bg-blue-600/10 hover:border-blue-500/50 transition flex flex-col items-center gap-2"
                  >
                    <i className={`fas fa-camera-retro text-xl ${scene.image ? 'text-green-500' : 'text-blue-500 group-hover:scale-110 transition'}`}></i>
                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-600 group-hover:text-blue-400">Render Frame</span>
                  </button>
                  <button 
                    onClick={() => processSceneVideo(idx)}
                    disabled={scene.isGenerating || !scene.image}
                    className="group p-4 rounded-2xl bg-slate-900/50 border border-slate-800 hover:bg-purple-600/10 hover:border-purple-500/50 transition disabled:opacity-10 flex flex-col items-center gap-2"
                  >
                    <i className={`fas fa-clapperboard text-xl ${scene.videoUrl ? 'text-green-500' : 'text-purple-500 group-hover:scale-110 transition'}`}></i>
                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-600 group-hover:text-purple-400">Animate</span>
                  </button>
                  <button 
                    onClick={() => processSceneAudio(idx)}
                    disabled={scene.isGenerating}
                    className="group p-4 rounded-2xl bg-slate-900/50 border border-slate-800 hover:bg-pink-600/10 hover:border-pink-500/50 transition flex flex-col items-center gap-2"
                  >
                    <i className={`fas fa-microphone-lines text-xl ${scene.audioBlob ? 'text-green-400' : 'text-pink-500 group-hover:scale-110 transition'}`}></i>
                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-600 group-hover:text-pink-400">Voice Over</span>
                  </button>
                </div>
              </div>

              <div className="bg-slate-950/80 p-5 rounded-2xl border border-slate-900 flex items-center justify-between gap-6 shadow-inner">
                <p className="text-xs italic text-slate-400 line-clamp-1 leading-relaxed flex-1">"{scene.dialogue}"</p>
                {scene.audioBlob && (
                  <button onClick={() => playAudio(scene.audioBlob!)} className="text-pink-500 hover:text-pink-400 whitespace-nowrap text-xs font-black flex items-center gap-3 bg-pink-500/10 px-4 py-2 rounded-xl transition">
                    <i className="fas fa-play"></i> PREVIEW
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderFinalizeStep = () => (
    <div className="max-w-5xl mx-auto space-y-16 pb-40 px-6">
      <div className="text-center space-y-8 py-12">
        <h2 className="text-7xl font-black bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-indigo-500 to-purple-600 tracking-tighter animate-in fade-in slide-in-from-bottom-4">
          World Premiere
        </h2>
        <p className="text-slate-500 max-w-2xl mx-auto font-medium text-lg italic">The completed saga, generated through Filmy Cartoon Studio Intelligence.</p>
        <div className="flex justify-center gap-6 flex-wrap">
           <button onClick={exportAllMedia} className="px-10 py-5 bg-gradient-to-r from-indigo-600 to-purple-700 rounded-3xl hover:shadow-2xl hover:shadow-indigo-500/40 transition-all font-black uppercase tracking-widest flex items-center gap-4 border border-white/10 group">
             <i className="fas fa-film group-hover:scale-110 transition"></i> Export Complete Visual Bundle
           </button>
           <button onClick={() => window.print()} className="px-10 py-5 bg-slate-900 border border-slate-800 rounded-3xl hover:bg-slate-800 transition font-black uppercase tracking-widest flex items-center gap-4 shadow-xl">
             <i className="fas fa-file-pdf"></i> View Printable Script
           </button>
        </div>
      </div>

      <div className="space-y-32">
        {scenes.map((scene, idx) => (
          <div key={scene.id} className="space-y-10">
            <div className="relative group rounded-[3rem] overflow-hidden shadow-[0_0_100px_rgba(0,0,0,0.8)] border-4 border-slate-900/50">
              {scene.videoUrl ? (
                <div className="relative w-full aspect-video">
                  <video src={scene.videoUrl} className="w-full h-full object-cover" autoPlay loop muted />
                  <button 
                    onClick={() => downloadAsset(scene.videoUrl!, `scene_${idx+1}_video.mp4`)}
                    className="absolute top-8 right-8 p-5 bg-black/60 hover:bg-indigo-600 text-white rounded-3xl opacity-0 group-hover:opacity-100 transition duration-500 z-10 shadow-2xl backdrop-blur-md"
                  >
                    <i className="fas fa-download text-xl"></i>
                  </button>
                </div>
              ) : scene.image ? (
                <div className="relative w-full" style={{ aspectRatio }}>
                  <img src={`data:image/png;base64,${scene.image}`} className="w-full h-full object-cover" alt={scene.title} />
                  <button 
                    onClick={() => downloadAsset(scene.image!, `scene_${idx+1}_image.png`, true)}
                    className="absolute top-8 right-8 p-5 bg-black/60 hover:bg-blue-600 text-white rounded-3xl opacity-0 group-hover:opacity-100 transition duration-500 z-10 shadow-2xl backdrop-blur-md"
                  >
                    <i className="fas fa-download text-xl"></i>
                  </button>
                </div>
              ) : (
                <div className="aspect-video bg-slate-950 flex items-center justify-center border-4 border-slate-900 border-dashed m-4 rounded-[2rem]">
                   <p className="text-slate-800 uppercase font-black tracking-[1em] text-2xl opacity-10">Empty Frame</p>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent flex flex-col justify-end p-16 translate-y-8 group-hover:translate-y-0 transition duration-1000">
                <div className="flex items-center gap-6 mb-6">
                   <span className="px-4 py-1.5 bg-blue-600 rounded-xl text-[10px] font-black uppercase tracking-[0.5em] shadow-lg">Beat {idx + 1}</span>
                   <h3 className="text-5xl font-black text-white tracking-tight">{scene.title}</h3>
                </div>
                <p className="text-slate-300 text-2xl leading-relaxed max-w-4xl font-medium drop-shadow-lg">{scene.dialogue}</p>
                {scene.audioBlob && (
                  <button 
                    onClick={() => playAudio(scene.audioBlob!)} 
                    className="mt-10 w-fit px-10 py-5 bg-white text-black hover:bg-blue-500 hover:text-white rounded-full flex items-center gap-4 font-black text-sm transition transform active:scale-95 shadow-2xl"
                  >
                    <i className="fas fa-volume-high"></i> NARRATE THIS BEAT
                  </button>
                )}
              </div>
            </div>
            
            <div className="flex justify-between items-center px-12 opacity-30 hover:opacity-100 transition duration-500">
               <div className="max-w-2xl">
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Technical Direction</p>
                  <p className="text-slate-500 italic text-sm">"{scene.action}"</p>
               </div>
               <div className="text-right">
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Production Level</p>
                  <p className="text-blue-500 font-mono text-xs">ULTRA HD PIPELINE</p>
               </div>
            </div>
          </div>
        ))}
      </div>

      <div className="text-center pt-32">
        <button 
          onClick={() => setCurrentStep(AppStep.CHARACTER)}
          className="px-16 py-6 bg-slate-900 border border-slate-800 rounded-[2.5rem] hover:bg-slate-800 transition font-black text-2xl uppercase tracking-[0.2em] shadow-2xl"
        >
          <i className="fas fa-plus-circle mr-4"></i> Create New Journey
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen pb-20 selection:bg-blue-500/30">
      <header className="sticky top-0 z-50 glass-panel border-b border-slate-800/50 px-8 py-5 flex justify-between items-center shadow-2xl">
        <div className="flex items-center gap-4 group cursor-pointer" onClick={() => setCurrentStep(AppStep.CHARACTER)}>
          <div className="w-12 h-12 bg-gradient-to-br from-blue-600 to-indigo-800 rounded-2xl flex items-center justify-center shadow-2xl group-hover:rotate-12 transition duration-500">
            <i className="fas fa-wand-magic-sparkles text-white text-xl"></i>
          </div>
          <h1 className="text-2xl font-black tracking-tighter uppercase">FILMY <span className="text-blue-500">CARTOON</span> BY RAJAT</h1>
        </div>
        <nav className="hidden lg:flex items-center gap-2 bg-slate-950/80 p-1.5 rounded-3xl border border-slate-800/50 shadow-inner">
          {[
            { id: AppStep.CHARACTER, label: 'Canvas', icon: 'fa-feather' },
            { id: AppStep.STORYBOARD, label: 'Script', icon: 'fa-align-left' },
            { id: AppStep.PRODUCTION, label: 'Studio', icon: 'fa-clapperboard' },
            { id: AppStep.FINALIZE, label: 'Premiere', icon: 'fa-crown' },
          ].map(step => (
            <button 
              key={step.id}
              onClick={() => setCurrentStep(step.id)}
              className={`flex items-center gap-3 px-8 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all duration-300 ${currentStep === step.id ? 'bg-blue-600 text-white shadow-2xl shadow-blue-600/30' : 'text-slate-600 hover:text-white'}`}
            >
              <i className={`fas ${step.icon}`}></i> {step.label}
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-6">
          <div className="hidden sm:flex flex-col text-right">
            <span className="text-[9px] text-slate-700 font-black uppercase tracking-widest">Pipeline</span>
            <span className="text-xs font-black text-blue-500">HD CINEMA ENGINE</span>
          </div>
          <div className="h-10 w-px bg-slate-800 hidden sm:block"></div>
          <button 
            onClick={exportProject} 
            className="w-12 h-12 rounded-2xl border border-slate-800 flex items-center justify-center hover:bg-slate-900 transition text-slate-600 hover:text-blue-500 shadow-xl"
          >
            <i className="fas fa-folder-open"></i>
          </button>
        </div>
      </header>

      <main className="container mx-auto mt-12">
        {currentStep === AppStep.CHARACTER && renderCharacterStep()}
        {currentStep === AppStep.STORYBOARD && renderStoryboardStep()}
        {currentStep === AppStep.PRODUCTION && renderProductionStep()}
        {currentStep === AppStep.FINALIZE && renderFinalizeStep()}
      </main>

      <footer className="mt-40 py-16 border-t border-slate-950 text-center text-slate-800 text-[10px] font-black uppercase tracking-[0.8em]">
        <p>Filmy Cartoon By Rajat • Neural Narrative Architecture 4.0 • 4K Cinema Engine</p>
      </footer>
    </div>
  );
};

export default App;

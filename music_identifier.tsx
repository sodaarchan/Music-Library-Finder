import React, { useState } from 'react';
import { Upload, Loader, Download, Trash2, Copy, Check } from 'lucide-react';

export default function MusicIdentifier() {
  const [filenames, setFilenames] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const cleanFilename = (filename) => {
    let clean = filename.replace(/\.[^/.]+$/, '');
    
    const libraryPatterns = [
      /\b(royalty[\s-]?free|royalty-free|rf[\s-]?\w+)\b/gi,
      /\b(free[\s-]?music|stock[\s-]?music)\b/gi,
      /\b(no[\s-]?copyright|copyright[\s-]?free)\b/gi,
      /\b(youtube[\s-]?audio|audio[\s-]?library|music[\s-]?library)\b/gi,
      /\b(epidemic[\s-]?sound|artlist|audiojungle|pond5|shutterstock)\b/gi,
      /\b(bensound|incompetech|monstercat|ninjamusic)\b/gi,
      /\b(pro[\s-]?unlimited|unlimited)\b/gi,
      /[-_]\s*\d+$/,
      /\s*\(\s*(prod|produced|by|remix|edit)\s*[^)]*\)\s*/gi,
      /[\[\(].*?(royalty|free|stock|library).*?[\]\)]/gi,
    ];

    libraryPatterns.forEach(pattern => {
      clean = clean.replace(pattern, '');
    });

    clean = clean.replace(/\s+/g, ' ').trim();
    clean = clean.replace(/^[-_\s]+|[-_\s]+$/g, '').trim();
    
    return clean;
  };

  const handleDragDrop = (e) => {
    e.preventDefault();
    setError('');
    const files = Array.from(e.dataTransfer.files);
    const names = files.map(f => f.name);
    setFilenames([...filenames, ...names]);
  };

  const handleTextInput = () => {
    if (!textInput.trim()) return;
    setError('');
    const names = textInput
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0);
    setFilenames([...filenames, ...names]);
    setTextInput('');
  };

  const searchMusicInfo = async (cleanName) => {
    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 1000,
          messages: [
            {
              role: 'user',
              content: `Search for "${cleanName}" music on Google.

Look through the search results and find the FIRST result from a music library website. Music library websites include: Epidemic Sound, Artlist, AudioJungle, Bensound, Incompetech, Monostercat, Pond5, Shutterstock, YouTube Audio Library, Ninjamusic, Free Music Archive, Soundly, FreePD, Pixabay, Pexels, or similar music library sites.

From that first music library result, extract:
1. The exact URL/link
2. The music track name
3. The artist name

Return ONLY this JSON: {"music":"","artist":"","link":""}

MUST find a music library result - keep checking results until you find one.`
            }
          ],
          tools: [
            {
              type: 'web_search_20250305',
              name: 'web_search'
            }
          ]
        })
      });

      const data = await response.json();
      const textContent = data.content
        .filter(c => c.type === 'text')
        .map(c => c.text || '')
        .join('');

      const jsonMatch = textContent.match(/\{[^{}]*"link"[^{}]*\}|\{[^{}]*\}/);
      
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          
          if (parsed.music && parsed.link && parsed.link.includes('http')) {
            return {
              original: cleanName,
              music: parsed.music || cleanName,
              artist: parsed.artist || 'Unknown',
              link: parsed.link
            };
          }
        } catch (e) {
          console.error('Parse error:', e);
        }
      }

      // Fallback with clean name
      return {
        original: cleanName,
        music: cleanName,
        artist: 'Unknown',
        link: 'No music library found'
      };
    } catch (err) {
      console.error('Search error:', err);
      return {
        original: cleanName,
        music: cleanName,
        artist: 'Unknown',
        link: 'Search failed'
      };
    }
  };

  const handleSearch = async () => {
    if (filenames.length === 0) {
      setError('Please add filenames first');
      return;
    }
    
    setLoading(true);
    setError('');
    const cleanedNames = filenames.map(cleanFilename);
    
    try {
      const searchResults = [];
      
      // Search sequentially instead of in parallel to avoid rate limiting
      for (let i = 0; i < cleanedNames.length; i++) {
        const result = await searchMusicInfo(cleanedNames[i]);
        searchResults.push(result);
        
        // Add small delay between requests to avoid rate limiting
        if (i < cleanedNames.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }
      
      setResults(searchResults);
      setFilenames([]);
      setTextInput('');
    } catch (err) {
      setError('Error searching: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const exportResults = () => {
    const csv = results
      .map(r => `"${r.music}","${r.artist}","${r.link}"`)
      .join('\n');
    const header = '"Music Name","Artist","Link"\n';
    const blob = new Blob([header + csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'music-info.csv';
    a.click();
  };

  const copyResults = () => {
    const text = results
      .map(r => `${r.music} - ${r.artist} [${r.link}]`)
      .join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const clearAll = () => {
    setFilenames([]);
    setResults([]);
    setTextInput('');
    setError('');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-white mb-2">🎵 Music Identifier</h1>
          <p className="text-slate-300">Clean filenames and find music info with one click</p>
        </div>

        {results.length === 0 ? (
          <>
            {/* Upload Section */}
            <div className="bg-slate-800 rounded-lg p-8 mb-6 border border-slate-700">
              <div
                onDrop={handleDragDrop}
                onDragOver={(e) => e.preventDefault()}
                className="border-2 border-dashed border-slate-600 rounded-lg p-8 text-center cursor-pointer hover:border-blue-500 transition"
              >
                <Upload className="w-12 h-12 text-slate-400 mx-auto mb-3" />
                <p className="text-white mb-2 font-semibold">Drop music files here</p>
                <p className="text-slate-400 text-sm">or paste filenames below</p>
              </div>

              {/* Text Input */}
              <div className="mt-6">
                <textarea
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Paste filenames here (one per line)..."
                  className="w-full h-24 bg-slate-700 text-white rounded px-4 py-3 placeholder-slate-400 border border-slate-600 focus:border-blue-500 focus:outline-none"
                />
                <button
                  onClick={handleTextInput}
                  className="mt-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded transition text-sm"
                >
                  Add Filenames
                </button>
              </div>

              {/* File List */}
              {filenames.length > 0 && (
                <div className="mt-6">
                  <p className="text-white font-semibold mb-3">{filenames.length} files added</p>
                  <div className="bg-slate-700 rounded max-h-32 overflow-y-auto">
                    {filenames.map((f, i) => (
                      <div key={i} className="px-4 py-2 border-b border-slate-600 text-slate-300 text-sm">
                        {f}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div className="bg-red-500/20 border border-red-500 text-red-200 rounded p-4 mb-6">
                {error}
              </div>
            )}

            {/* Search Button */}
            <div className="flex gap-3">
              <button
                onClick={handleSearch}
                disabled={filenames.length === 0 || loading}
                className="flex-1 bg-green-600 hover:bg-green-700 disabled:bg-slate-600 text-white px-8 py-4 rounded-lg font-bold text-lg transition flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <Loader className="animate-spin w-6 h-6" />
                    Searching...
                  </>
                ) : (
                  `Search & Identify (${filenames.length})`
                )}
              </button>
              
              {filenames.length > 0 && (
                <button
                  onClick={clearAll}
                  className="bg-red-600 hover:bg-red-700 text-white px-6 py-4 rounded-lg font-semibold transition"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            {/* Results */}
            <div className="bg-slate-800 rounded-lg p-6 border border-slate-700 mb-6">
              {(() => {
                const total = results.length;
                const failed = results.filter(r => !r.link || r.link.includes('found') || r.link.includes('failed')).length;
                const success = total - failed;
                
                return (
                  <div className="mb-4 p-4 bg-slate-700 rounded border border-slate-600">
                    <p className="text-white font-semibold">
                      Total <span className="text-blue-400">{total}</span> | 
                      Success <span className="text-green-400">{success}</span> | 
                      Fail to fetch link <span className="text-red-400">{failed}</span>
                    </p>
                  </div>
                );
              })()}
              
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-2xl font-bold text-white">Results ({results.length})</h2>
                <div className="flex gap-2">
                  <button
                    onClick={copyResults}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded transition flex items-center gap-2 text-sm"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    onClick={exportResults}
                    className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded transition flex items-center gap-2 text-sm"
                  >
                    <Download className="w-4 h-4" />
                    CSV
                  </button>
                </div>
              </div>
              
              <div className="bg-slate-700 rounded p-4 border border-slate-600 font-mono text-sm space-y-2 max-h-96 overflow-y-auto">
                {results.map((result, i) => (
                  <p key={i} className="text-white break-words">
                    {result.music} - {result.artist} [<span className="text-blue-300 hover:text-blue-100 cursor-pointer" onClick={() => window.open(result.link, '_blank')}>{result.link}</span>]
                  </p>
                ))}
              </div>
            </div>

            {/* Back Button */}
            <button
              onClick={clearAll}
              className="w-full bg-slate-700 hover:bg-slate-600 text-white px-6 py-3 rounded-lg font-semibold transition"
            >
              ← Start Over
            </button>
          </>
        )}
      </div>
    </div>
  );
}
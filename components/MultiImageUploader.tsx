'use client'

import { useState } from 'react'

// Envoi de plusieurs images (une par une, via /api/upload) avec ordre modifiable.
export default function MultiImageUploader({
  urls,
  onChange,
  type,
  max = 10,
  disabled = false,
  onBusyChange,
}: {
  urls: string[]
  onChange: (urls: string[]) => void
  type: 'post' | 'article'
  max?: number
  disabled?: boolean
  onBusyChange?: (busy: boolean) => void
}) {
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')

  const setBusyBoth = (b: boolean) => {
    setBusy(b)
    onBusyChange?.(b)
  }

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const files = Array.from(input.files || [])
    if (files.length === 0) return
    const place = max - urls.length
    if (place <= 0) {
      alert(`Maximum ${max} images.`)
      input.value = ''
      return
    }
    const retenus = files.slice(0, place)
    if (files.length > place) alert(`Maximum ${max} images : seules les ${place} premières sont envoyées.`)

    setBusyBoth(true)
    const result = [...urls]
    for (let i = 0; i < retenus.length; i++) {
      setProgress(`Envoi ${i + 1}/${retenus.length}...`)
      const fd = new FormData()
      fd.append('file', retenus[i])
      fd.append('type', type)
      try {
        const res = await fetch('/api/upload', { method: 'POST', body: fd })
        const data = await res.json()
        if (res.ok && data.url) {
          result.push(data.url)
          onChange([...result])
        } else {
          alert(`Erreur upload (${retenus[i].name}) : ${data.error || 'Erreur inconnue'}`)
        }
      } catch (err) {
        alert(`Erreur upload (${retenus[i].name}) : ${err instanceof Error ? err.message : 'Erreur inconnue'}`)
      }
    }
    setProgress('')
    setBusyBoth(false)
    input.value = ''
  }

  const move = (i: number, d: -1 | 1) => {
    const j = i + d
    if (j < 0 || j >= urls.length) return
    const next = [...urls]
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2 items-center">
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={handleFiles}
          disabled={busy || disabled || urls.length >= max}
          className="flex-1 px-3 py-2 border rounded-lg"
        />
        {busy && <span className="text-sm text-gray-600">{progress || 'Upload...'}</span>}
      </div>
      <p className="text-xs text-gray-500">{urls.length}/{max} images. L&apos;ordre ci-dessous est l&apos;ordre de publication.</p>
      {urls.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {urls.map((u, i) => (
            <div key={`${u}-${i}`} className="w-24 text-center">
              <div className="relative">
                <img src={u} alt="" className="w-24 h-24 object-cover rounded border" />
                <span className="absolute top-1 left-1 bg-black/70 text-white text-xs rounded px-1.5">{i + 1}</span>
              </div>
              <div className="flex justify-between mt-1 text-sm">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="px-1 disabled:opacity-30" title="Monter">←</button>
                <button type="button" onClick={() => onChange(urls.filter((_, k) => k !== i))} className="px-1 text-red-600" title="Retirer">✕</button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === urls.length - 1} className="px-1 disabled:opacity-30" title="Descendre">→</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

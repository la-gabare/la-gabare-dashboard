'use client'

import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export type Point = { id: number; nom: string; lat: number; lng: number; couleur: string }

export default function CarteProspects({ points, selection, onChoisir }: { points: Point[]; selection: number | null; onChoisir: (id: number) => void }) {
  const conteneur = useRef<HTMLDivElement>(null)
  const carte = useRef<L.Map | null>(null)
  const calque = useRef<L.LayerGroup | null>(null)
  const cadree = useRef(false)

  useEffect(() => {
    if (!conteneur.current || carte.current) return
    carte.current = L.map(conteneur.current).setView([47.3, 0.7], 8)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
    }).addTo(carte.current)
    calque.current = L.layerGroup().addTo(carte.current)
    return () => { carte.current?.remove(); carte.current = null }
  }, [])

  useEffect(() => {
    if (!carte.current || !calque.current) return
    calque.current.clearLayers()
    for (const p of points) {
      const actif = p.id === selection
      L.circleMarker([p.lat, p.lng], { radius: actif ? 11 : 8, color: actif ? '#222' : '#fff', weight: actif ? 3 : 2, fillColor: p.couleur, fillOpacity: 0.95 })
        .bindTooltip(p.nom).on('click', () => onChoisir(p.id)).addTo(calque.current)
    }
    // on cadre une seule fois sur l'ensemble, ensuite la vue reste là où vous l'avez mise
    if (!cadree.current && points.length > 0) {
      carte.current.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])), { padding: [40, 40], maxZoom: 11 })
      cadree.current = true
    }
  }, [points, selection, onChoisir])

  return <div ref={conteneur} className="w-full h-[60vh] lg:h-[75vh] rounded-xl border border-[var(--line)] z-0" />
}

import { useState } from 'react'

/** A photo from /photos. Until that file exists it shows a warm field gradient
 *  labelled with the file name, so it is clear which photo goes where. */
export default function Photo({ name, alt, className = '', imgClass = '', eager = false }: {
  name: string; alt: string; className?: string; imgClass?: string; eager?: boolean
}) {
  const [missing, setMissing] = useState(false)
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br from-[#2f4a34] via-[#5f6f3c] to-[#c89a52] ${className}`}>
      {missing
        ? <span className="absolute bottom-3 left-3 rounded-md bg-black/45 px-2 py-1 font-mono text-[10px] text-cream/85">{name}.webp</span>
        : <img src={`${import.meta.env.BASE_URL}photos/${name}.webp`} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setMissing(true)}
            className={`absolute inset-0 h-full w-full object-cover ${imgClass}`} />}
    </div>
  )
}

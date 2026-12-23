import { useCallback, useEffect, useRef, useState } from 'react'
import { ImageUp, Loader2 } from 'lucide-react'
import jsQR from 'jsqr'
import { parsePaymentUri, type ParsedPayment } from '@/lib/paymentUri'
import { Sheet } from './Sheet'

export type ScanResult = Extract<ParsedPayment, { ok: true }>

interface QrScannerProps {
  open: boolean
  onClose: () => void
  onResult: (result: ScanResult) => void
}

export function QrScanner({ open, onClose, onResult }: QrScannerProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Scan a QR code">
      <ScannerBody onResult={onResult} />
    </Sheet>
  )
}

const NO_CAMERA = 'Camera access is not available here. Upload a QR image instead.'

/** Mounted only while the sheet is open, so every scan starts from fresh state. */
function ScannerBody({ onResult }: { onResult: (result: ScanResult) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const hasCamera = 'mediaDevices' in navigator && typeof navigator.mediaDevices?.getUserMedia === 'function'
  const [starting, setStarting] = useState(hasCamera)
  const [cameraError, setCameraError] = useState<string | null>(hasCamera ? null : NO_CAMERA)
  const [scanMessage, setScanMessage] = useState<string | null>(null)

  const handleText = useCallback(
    (text: string): boolean => {
      const parsed = parsePaymentUri(text)
      if (parsed.ok) {
        onResult(parsed)
        return true
      }
      setScanMessage(parsed.reason)
      return false
    },
    [onResult],
  )

  useEffect(() => {
    if (!hasCamera) return

    const run: { stream?: MediaStream; raf: number; stopped: boolean } = { raf: 0, stopped: false }
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })

    const tick = () => {
      if (run.stopped) return
      const video = videoRef.current
      if (video && ctx && video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
        const scale = Math.min(1, 640 / video.videoWidth)
        canvas.width = Math.floor(video.videoWidth * scale)
        canvas.height = Math.floor(video.videoHeight * scale)
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        const frame = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const code = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: 'dontInvert' })
        if (code?.data && handleText(code.data)) return
      }
      run.raf = requestAnimationFrame(tick)
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then(async (s) => {
        if (run.stopped) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        run.stream = s
        const video = videoRef.current
        if (video) {
          video.srcObject = s
          await video.play().catch(() => undefined)
        }
        setStarting(false)
        run.raf = requestAnimationFrame(tick)
      })
      .catch((e: { name?: string }) => {
        setStarting(false)
        setCameraError(
          e?.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access, or upload a QR image instead.'
            : 'No camera could be started. Upload a QR image instead.',
        )
      })

    return () => {
      run.stopped = true
      cancelAnimationFrame(run.raf)
      run.stream?.getTracks().forEach((t) => t.stop())
    }
  }, [handleText, hasCamera])

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setScanMessage(null)
    try {
      const bitmap = await createImageBitmap(file)
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height))
      canvas.width = Math.floor(bitmap.width * scale)
      canvas.height = Math.floor(bitmap.height * scale)
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('canvas')
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height)
      const code = jsQR(frame.data, frame.width, frame.height)
      if (!code) {
        setScanMessage('No QR code was found in that image.')
        return
      }
      handleText(code.data)
    } catch {
      setScanMessage('That image could not be read.')
    }
  }

  return (
    <>
      <div className="space-y-3">
        <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-[#0d1b2f]">
          {!cameraError && <video ref={videoRef} muted playsInline className="size-full object-cover" />}
          {starting && (
            <div className="absolute inset-0 flex items-center justify-center text-white/80">
              <Loader2 className="size-6 animate-spin" />
            </div>
          )}
          {cameraError && (
            <div className="flex size-full items-center justify-center p-6 text-center text-sm text-white/80">{cameraError}</div>
          )}
          {!cameraError && !starting && (
            <div className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-white/70" aria-hidden="true" />
          )}
        </div>

        <p className="text-center text-xs text-[var(--muted)]">Point the camera at a wallet address or USDC payment QR code.</p>
        {scanMessage && (
          <p role="alert" className="rounded-xl bg-[rgba(186,43,76,0.08)] p-3 text-xs text-[var(--danger)]">
            {scanMessage}
          </p>
        )}

        <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
        <button type="button" className="btn btn-ghost w-full" onClick={() => fileRef.current?.click()}>
          <ImageUp className="size-4" /> Upload a QR image
        </button>
      </div>
    </>
  )
}

import { useState, useEffect } from 'react'
import { Icon } from '../ui.jsx'

export function InstallPwaBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState(null)
  const [isDismissed, setIsDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('sc_pwa_dismissed') === '1'
    } catch {
      return false
    }
  })
  const [isStandalone, setIsStandalone] = useState(false)
  const [isIOS, setIsIOS] = useState(false)
  const [showIOSTip, setShowIOSTip] = useState(false)

  useEffect(() => {
    // Check if app is already running in standalone PWA window
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    setIsStandalone(standalone)

    // Check for iOS Safari
    const userAgent = window.navigator.userAgent.toLowerCase()
    const isIosDevice = /iphone|ipad|ipod/.test(userAgent) && !window.MSStream
    const isSafari = /safari/.test(userAgent) && !/chrome|crios|fxios/.test(userAgent)
    setIsIOS(isIosDevice && isSafari)

    // Listen for modern browser PWA install event
    const handler = (e) => {
      e.preventDefault()
      setDeferredPrompt(e)
    }

    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  const handleInstallClick = async () => {
    if (!deferredPrompt) return
    deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    if (outcome === 'accepted') {
      setDeferredPrompt(null)
    }
  }

  const handleDismiss = () => {
    setIsDismissed(true)
    try {
      sessionStorage.setItem('sc_pwa_dismissed', '1')
    } catch {
      // ignore
    }
  }

  // If already installed or dismissed, hide
  if (isStandalone || isDismissed) return null

  // If deferredPrompt is available (Android Chrome, Desktop Chrome/Edge)
  if (deferredPrompt) {
    return (
      <div className="pwa-install-banner">
        <div className="pwa-banner-content">
          <div className="pwa-icon-box">
            <svg width="24" height="24" viewBox="0 0 512 512" fill="none" aria-hidden="true">
              <rect width="512" height="512" rx="120" fill="#0f172a" />
              <circle cx="256" cy="256" r="160" stroke="#3b82f6" strokeWidth="32" strokeDasharray="30 15" />
              <path d="M160 260l70 70 140-160" fill="none" stroke="#10b981" strokeWidth="44" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div className="pwa-text-box">
            <div className="pwa-title">Install Study Circle App</div>
            <div className="pwa-sub">1-tap access to timetable, roll call, report cards & fee receipts.</div>
          </div>
        </div>
        <div className="pwa-action-box">
          <button type="button" className="btn btn-primary" onClick={handleInstallClick} style={{ padding: '6px 14px', fontSize: '0.84rem' }}>
            Install App
          </button>
          <button type="button" className="link pwa-close-btn" onClick={handleDismiss} title="Dismiss" aria-label="Dismiss banner">
            ✕
          </button>
        </div>
      </div>
    )
  }

  // If iOS Safari, show helper
  if (isIOS) {
    return (
      <div className="pwa-install-banner pwa-ios-banner">
        <div className="pwa-banner-content">
          <div className="pwa-icon-box">
            <Icon name="building" size={20} />
          </div>
          <div className="pwa-text-box">
            <div className="pwa-title">Study Circle on your iPhone</div>
            <div className="pwa-sub">Add this app to your Home Screen for full-screen mode.</div>
          </div>
        </div>
        <div className="pwa-action-box">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowIOSTip(!showIOSTip)}
            style={{ padding: '5px 12px', fontSize: '0.82rem' }}
          >
            {showIOSTip ? 'Hide Tip' : 'How to Add'}
          </button>
          <button type="button" className="link pwa-close-btn" onClick={handleDismiss} title="Dismiss" aria-label="Dismiss banner">
            ✕
          </button>
        </div>
        {showIOSTip && (
          <div className="pwa-ios-tip-box">
            Tap the <strong>Share</strong> button <span style={{ fontSize: '1.1rem' }}>⎋</span> at the bottom of Safari, then select <strong>Add to Home Screen ⊞</strong>.
          </div>
        )}
      </div>
    )
  }

  return null
}

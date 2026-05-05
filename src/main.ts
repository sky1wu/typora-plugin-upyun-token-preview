import { Plugin, PluginSettings, SettingTab } from '@typora-community-plugin/core'
import { DEFAULT_SETTINGS, signSrcset, signUrl, stripToken, type UpyunTokenSettings } from './token'

const PLUGIN_DISPLAY_NAME = 'UPYUN Token Preview'

export default class UpyunTokenPreviewPlugin extends Plugin<UpyunTokenSettings> {
  private observer: MutationObserver | null = null
  private rescanTimer: number | null = null

  async onload() {
    this.registerSettings(new PluginSettings(this.app, this.manifest, { version: 1 }))
    this.settings.setDefault(DEFAULT_SETTINGS)
    this.registerSettingTab(new UpyunTokenPreviewSettingTab(this))

    this.observer = new MutationObserver(mutations => this.handleMutations(mutations))
    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src', 'srcset', 'data-src', 'data-original-src'],
    })

    document.addEventListener('copy', this.handleCopy, true)
    document.addEventListener('error', this.handleImageError, true)
    this.register(() => document.removeEventListener('copy', this.handleCopy, true))
    this.register(() => document.removeEventListener('error', this.handleImageError, true))
    this.register(() => this.observer?.disconnect())

    this.rescan()
  }

  onunload() {
    this.observer?.disconnect()
    this.observer = null
    if (this.rescanTimer !== null) window.clearTimeout(this.rescanTimer)
  }

  rescan() {
    this.scheduleScan(document.body)
  }

  private handleMutations(mutations: MutationRecord[]) {
    for (const mutation of mutations) {
      if (mutation.type === 'attributes' && mutation.target instanceof HTMLImageElement) {
        this.signImage(mutation.target)
      }

      for (const node of Array.from(mutation.addedNodes)) {
        if (node instanceof HTMLElement) {
          this.scheduleScan(node)
        }
      }
    }
  }

  private scheduleScan(root: ParentNode) {
    if (this.rescanTimer !== null) window.clearTimeout(this.rescanTimer)
    this.rescanTimer = window.setTimeout(() => {
      this.rescanTimer = null
      this.scan(root)
    }, 50)
  }

  private scan(root: ParentNode) {
    if (root instanceof HTMLImageElement) {
      this.signImage(root)
      return
    }

    root.querySelectorAll('img').forEach(img => this.signImage(img as HTMLImageElement))
  }

  private signImage(img: HTMLImageElement, forceRetry = false) {
    const settings = this.getTokenSettings()

    const originalSrc = this.getOriginalSrc(img)
    const signedSrc = signUrl(originalSrc, settings)
    if (signedSrc !== originalSrc) {
      img.dataset.upyunOriginalSrc = originalSrc
      img.setAttribute('referrerpolicy', 'no-referrer')

      const currentSrc = img.getAttribute('src') || ''
      const hasAlreadyTried = img.dataset.upyunLastSignedSrc === signedSrc
      const shouldUpdate = currentSrc !== signedSrc && (!hasAlreadyTried || forceRetry)

      if (shouldUpdate) {
        img.dataset.upyunLastSignedSrc = signedSrc
        img.setAttribute('src', signedSrc)
      }
    }

    const originalSrcset = img.dataset.upyunOriginalSrcset || img.getAttribute('srcset') || ''
    if (originalSrcset) {
      const signedSrcset = signSrcset(originalSrcset, settings)
      if (signedSrcset !== originalSrcset) {
        img.dataset.upyunOriginalSrcset = originalSrcset
        if (img.getAttribute('srcset') !== signedSrcset) {
          img.setAttribute('srcset', signedSrcset)
        }
      }
    }
  }

  private getOriginalSrc(img: HTMLImageElement): string {
    const recorded = img.dataset.upyunOriginalSrc
    if (recorded) return recorded

    const candidates = [
      img.getAttribute('data-src'),
      img.getAttribute('data-original-src'),
      img.getAttribute('src'),
      img.currentSrc,
    ]

    const signedOrOriginal = candidates.find(value => {
      if (!value) return false
      return value.includes('_upt=') || signUrl(value, this.getTokenSettings()) !== value
    })

    return signedOrOriginal ? stripToken(signedOrOriginal) : ''
  }

  private getTokenSettings(): UpyunTokenSettings {
    return {
      domains: this.settings.get('domains'),
      secret: this.settings.get('secret'),
      ttl: this.settings.get('ttl'),
      scheme: this.settings.get('scheme'),
    }
  }

  private handleCopy = (event: ClipboardEvent) => {
    const clipboard = event.clipboardData
    if (!clipboard) return

    let changed = false
    const html = clipboard.getData('text/html')
    const text = clipboard.getData('text/plain')

    if (html.includes('_upt=')) {
      clipboard.setData('text/html', stripToken(html))
      changed = true
    }

    if (text.includes('_upt=')) {
      clipboard.setData('text/plain', stripToken(text))
      changed = true
    }

    if (changed) {
      event.preventDefault()
    }
  }

  private handleImageError = (event: Event) => {
    const target = event.target
    if (!(target instanceof HTMLImageElement)) return

    const currentSrc = target.getAttribute('src') || ''
    if (currentSrc.includes('_upt=')) {
      target.dataset.upyunPreviewFailed = '1'
      return
    }

    if (target.dataset.upyunErrorRetried !== '1') {
      target.dataset.upyunErrorRetried = '1'
      this.signImage(target, true)
    }
  }
}

class UpyunTokenPreviewSettingTab extends SettingTab {
  get name() {
    return PLUGIN_DISPLAY_NAME
  }

  constructor(private plugin: UpyunTokenPreviewPlugin) {
    super()
  }

  show() {
    const { plugin } = this
    this.containerEl.innerHTML = ''

    this.addSetting(setting => {
      setting.addName('又拍云 CDN 域名')
      setting.addDescription('一行一个或逗号分隔。留空时会尝试处理所有图片 URL。')
      setting.addText(input => {
        input.value = plugin.settings.get('domains')
        input.placeholder = 'images.example.com, cdn.example.com'
        input.oninput = () => {
          plugin.settings.set('domains', input.value)
          plugin.rescan()
        }
      })
    })

    this.addSetting(setting => {
      setting.addName('Token 密钥')
      setting.addDescription('与又拍云 CDN 控制台 Token 防盗链密钥保持一致。')
      setting.addText(input => {
        input.type = 'password'
        input.value = plugin.settings.get('secret')
        input.oninput = () => {
          plugin.settings.set('secret', input.value)
          plugin.rescan()
        }
      })
    })

    this.addSetting(setting => {
      setting.addName('Token 有效期')
      setting.addDescription('单位秒，默认 600。每次 Typora 渲染图片时都会重新生成。')
      setting.addText(input => {
        input.type = 'number'
        input.min = '1'
        input.value = String(plugin.settings.get('ttl'))
        input.oninput = () => {
          plugin.settings.set('ttl', Number.parseInt(input.value, 10) || DEFAULT_SETTINGS.ttl)
          plugin.rescan()
        }
      })
    })

    this.addSetting(setting => {
      setting.addName('输出协议')
      setting.addDescription('建议保持 https。')
      setting.addSelect({
        options: ['https', 'http'],
        selected: plugin.settings.get('scheme'),
        onchange: event => {
          plugin.settings.set('scheme', event.target.value as 'https' | 'http')
          plugin.rescan()
        },
      })
    })

    super.show()
  }
}

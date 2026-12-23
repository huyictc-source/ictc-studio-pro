import { dict } from '../../i18n'

/**
 * An off-screen surface a pass can draw into and the next pass can read from.
 *
 * Eight bits per channel, deliberately. Half-float intermediates would carry a
 * little more precision through the chain, but a 24 megapixel export needs three
 * of these live at once, and at eight bytes per pixel that is over half a
 * gigabyte of GPU memory for a file the user expects to just save. The data here
 * is display-referred and already in 0..1; the dither in the final pass covers
 * the banding that the extra bits would have prevented.
 */
/** Max pixels for 16-bit half-float intermediates to keep VRAM usage safe. */
const HALF_FLOAT_MAX_PIXELS = 16_000_000

export class RenderTarget {
  readonly texture: WebGLTexture
  private readonly framebuffer: WebGLFramebuffer
  private readonly supportsHalfFloat: boolean
  private width = 0
  private height = 0

  constructor(private readonly gl: WebGL2RenderingContext) {
    const texture = gl.createTexture()
    const framebuffer = gl.createFramebuffer()
    if (!texture || !framebuffer) throw new Error(dict().notices.gpuMemory)

    this.texture = texture
    this.framebuffer = framebuffer
    // Enable 16-bit half-float colour buffers when supported by the GPU driver
    // so multi-pass chains (curves + LUT + clarity + glow) remain band-free.
    this.supportsHalfFloat = Boolean(gl.getExtension('EXT_color_buffer_float'))

    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  }

  /** Allocates or reallocates storage. A no-op when the size is unchanged. */
  resize(width: number, height: number): void {
    if (this.width === width && this.height === height) return
    const gl = this.gl
    const useHalfFloat = this.supportsHalfFloat && width * height <= HALF_FLOAT_MAX_PIXELS

    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    if (useHalfFloat) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null)
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0)
    if (useHalfFloat && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)

    this.width = width
    this.height = height
  }

  bind(): void {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.framebuffer)
    this.gl.viewport(0, 0, this.width, this.height)
  }

  dispose(): void {
    this.gl.deleteTexture(this.texture)
    this.gl.deleteFramebuffer(this.framebuffer)
  }
}

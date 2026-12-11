"""Gera imagens ilustrativas (JPEG) dos dez produtos iniciais em fotografias/.

Requer Pillow: pip install pillow
Uso: python scripts/gerar_fotografias.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

DESTINO = Path(__file__).resolve().parent.parent / "fotografias"
LARGURA, ALTURA = 640, 480

# arquivo -> (rótulo, cor de fundo, forma)
PRODUTOS = {
    "notebook-dell.jpg": ("Notebook Dell", (30, 90, 160), "notebook"),
    "monitor-lg-27.jpg": ("Monitor LG 27", (60, 60, 110), "monitor"),
    "teclado-mecanico.jpg": ("Teclado mecânico", (120, 50, 90), "teclado"),
    "mouse-sem-fio.jpg": ("Mouse sem fio", (40, 120, 100), "mouse"),
    "ssd-nvme-1tb.jpg": ("SSD NVMe 1 TB", (150, 70, 40), "placa"),
    "memoria-ram-16gb.jpg": ("Memória RAM 16 GB", (30, 110, 60), "placa"),
    "headset-usb.jpg": ("Headset USB", (100, 80, 40), "headset"),
    "webcam-full-hd.jpg": ("Webcam Full HD", (70, 70, 70), "webcam"),
    "roteador-wifi-6.jpg": ("Roteador Wi-Fi 6", (20, 100, 130), "roteador"),
    "pen-drive-128gb.jpg": ("Pen drive 128 GB", (140, 40, 50), "pendrive"),
}

CLARO = (240, 240, 240)
ESCURO = (35, 35, 35)


def fonte(tamanho):
    for nome in ("arial.ttf", "DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(nome, tamanho)
        except OSError:
            continue
    return ImageFont.load_default()


def desenhar(d, forma):
    if forma == "notebook":
        d.rectangle((170, 120, 470, 290), fill=ESCURO, outline=CLARO, width=4)
        d.rectangle((185, 135, 455, 275), fill=(120, 180, 240))
        d.polygon([(120, 300), (520, 300), (550, 330), (90, 330)], fill=CLARO)
    elif forma == "monitor":
        d.rectangle((140, 100, 500, 280), fill=ESCURO, outline=CLARO, width=4)
        d.rectangle((155, 115, 485, 265), fill=(120, 180, 240))
        d.rectangle((300, 280, 340, 320), fill=CLARO)
        d.rectangle((250, 320, 390, 335), fill=CLARO)
    elif forma == "teclado":
        d.rounded_rectangle((90, 150, 550, 310), 14, fill=ESCURO, outline=CLARO, width=3)
        for linha in range(4):
            for col in range(12):
                x = 105 + col * 36
                y = 165 + linha * 35
                d.rectangle((x, y, x + 28, y + 27), fill=CLARO)
    elif forma == "mouse":
        d.ellipse((250, 110, 390, 320), fill=CLARO, outline=ESCURO, width=4)
        d.line((320, 110, 320, 200), fill=ESCURO, width=4)
        d.line((250, 200, 390, 200), fill=ESCURO, width=4)
    elif forma == "placa":
        d.rectangle((110, 170, 530, 300), fill=ESCURO, outline=CLARO, width=4)
        for i in range(6):
            d.rectangle((135 + i * 45, 190, 165 + i * 45, 230), fill=CLARO)
        for i in range(20):
            d.rectangle((120 + i * 20, 300, 130 + i * 20, 320), fill=(220, 190, 60))
    elif forma == "headset":
        d.arc((190, 90, 450, 330), 180, 360, fill=CLARO, width=14)
        d.rounded_rectangle((170, 200, 230, 310), 18, fill=ESCURO, outline=CLARO, width=4)
        d.rounded_rectangle((410, 200, 470, 310), 18, fill=ESCURO, outline=CLARO, width=4)
        d.line((440, 310, 380, 350), fill=CLARO, width=6)
        d.ellipse((365, 340, 395, 365), fill=CLARO)
    elif forma == "webcam":
        d.ellipse((230, 110, 410, 290), fill=ESCURO, outline=CLARO, width=6)
        d.ellipse((275, 155, 365, 245), fill=(120, 180, 240), outline=CLARO, width=3)
        d.rectangle((300, 290, 340, 320), fill=CLARO)
        d.rectangle((250, 320, 390, 335), fill=CLARO)
    elif forma == "roteador":
        d.rounded_rectangle((120, 230, 520, 320), 12, fill=ESCURO, outline=CLARO, width=4)
        for x in (160, 260, 380, 480):
            d.line((x, 230, x, 110), fill=CLARO, width=8)
        for i in range(4):
            d.ellipse((150 + i * 30, 268, 164 + i * 30, 282), fill=(80, 220, 120))
    elif forma == "pendrive":
        d.rounded_rectangle((200, 190, 440, 270), 14, fill=ESCURO, outline=CLARO, width=4)
        d.rectangle((440, 205, 520, 255), fill=CLARO)
        d.rectangle((460, 220, 475, 240), fill=ESCURO)
        d.rectangle((485, 220, 500, 240), fill=ESCURO)


def gerar():
    DESTINO.mkdir(parents=True, exist_ok=True)
    for arquivo, (rotulo, cor, forma) in PRODUTOS.items():
        img = Image.new("RGB", (LARGURA, ALTURA), cor)
        d = ImageDraw.Draw(img)
        desenhar(d, forma)
        f = fonte(34)
        largura_texto = d.textlength(rotulo, font=f)
        d.text(((LARGURA - largura_texto) / 2, 400), rotulo, fill=CLARO, font=f)
        img.save(DESTINO / arquivo, "JPEG", quality=85)
        print(f"Gerado: {DESTINO / arquivo}")


if __name__ == "__main__":
    gerar()

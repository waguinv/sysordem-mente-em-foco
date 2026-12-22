"""Fluxo de ponta a ponta no Android simulado, com API e banco locais (nunca a produção).

Conta -> consentimento -> lembrete toca -> app fechado e aberto SEM internet -> check-in guardado -> internet volta -> check-in no banco.
Uso (dentro do simulador do CI): python3 fluxo_sem_internet.py <apk>
"""
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta

PACOTE = "br.com.sysordemsistemas.menteemfoco"
PASTA = "evidencia"
fotos = 0


def adb(*args: str) -> str:
    return subprocess.run(["adb", *args], capture_output=True, text=True, timeout=120).stdout


def foto(nome: str) -> None:
    global fotos
    fotos += 1
    dados = subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=60).stdout
    with open(f"{PASTA}/{fotos:02d}-{nome}.png", "wb") as f:
        f.write(dados)


def elementos() -> list[tuple[str, str, tuple[int, int, int, int]]]:
    adb("shell", "rm", "-f", "/sdcard/t.xml")
    adb("shell", "uiautomator", "dump", "/sdcard/t.xml")
    xml = adb("exec-out", "cat", "/sdcard/t.xml")
    try:
        raiz = ET.fromstring(xml)
    except ET.ParseError:
        return []
    achados = []
    for n in raiz.iter("node"):
        x1, y1, x2, y2 = map(int, re.findall(r"-?\d+", n.get("bounds", "[0,0][0,0]")))
        texto = n.get("content-desc") or n.get("text") or ""
        if texto and x2 > x1 and y2 > y1:
            achados.append((texto, n.get("class", ""), (x1, y1, x2, y2)))
    return achados


def esperar(trecho: str, segundos: int = 60) -> None:
    fim = time.time() + segundos
    vistos: list[str] = []
    while time.time() < fim:
        vistos = [t for t, _, _ in elementos()]
        if any(trecho in t for t in vistos):
            print(f"ok: {trecho}", flush=True)
            return
        time.sleep(1)
    raise SystemExit(f"NÃO apareceu: {trecho}. Na tela: {vistos}")


def tocar(rotulo: str, classe: str = "", segundos: int = 60) -> None:
    """Toca no elemento com esse rótulo exato, rolando a tela se precisar."""
    fim = time.time() + segundos
    tentativa = 0
    while time.time() < fim:
        for t, c, (x1, y1, x2, y2) in elementos():
            # perto do rodapé o selo de suporte pode cobrir o botão: rola mais um pouco
            if t == rotulo and classe in c and y2 < altura - 140 and y1 > 60:
                adb("shell", "input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2))
                time.sleep(0.8)
                return
        tentativa += 1
        de, para = (0.7, 0.4) if (tentativa // 6) % 2 == 0 else (0.4, 0.7)
        adb("shell", "input", "swipe", str(largura // 2), str(int(altura * de)), str(largura // 2), str(int(altura * para)), "300")
        time.sleep(0.6)
    raise SystemExit(f"Não achei para tocar: {rotulo}. Na tela: {[t for t, _, _ in elementos()]}")


def fechar_teclado() -> None:
    if "mInputShown=true" in adb("shell", "dumpsys", "input_method"):
        adb("shell", "input", "keyevent", "4")
        time.sleep(0.8)


def escrever(rotulo: str, valor: str, apagar: int = 0) -> None:
    tocar(rotulo, "EditText")
    if apagar:
        adb("shell", "input", "keyevent", "KEYCODE_MOVE_END")
        for _ in range(apagar):
            adb("shell", "input", "keyevent", "KEYCODE_DEL")
    adb("shell", "input", "text", valor)
    fechar_teclado()


def abrir() -> None:
    adb("shell", "monkey", "-p", PACOTE, "-c", "android.intent.category.LAUNCHER", "1")


def reabrir_do_zero() -> None:
    adb("shell", "am", "force-stop", PACOTE)
    time.sleep(2)
    abrir()


def modo_aviao(ligado: bool) -> None:
    adb("shell", "cmd", "connectivity", "airplane-mode", "enable" if ligado else "disable")
    time.sleep(4)


def checkins_no_banco() -> str:
    r = subprocess.run(
        ["psql", os.environ["DATABASE_URL"], "-Atc", "SELECT count(*), min(focus_score) FROM daily_checkins"],
        capture_output=True, text=True, timeout=30, check=True,
    )
    return r.stdout.strip()


def lembrete_toca() -> None:
    tocar("Configurações")
    esperar("Lembrete de check-in")
    agora = datetime.strptime(adb("shell", "date", "+%Y-%m-%dT%H:%M").strip(), "%Y-%m-%dT%H:%M")
    alvo = agora + timedelta(minutes=4)
    if alvo.date() != agora.date():
        raise SystemExit("Perto da meia-noite no simulador: rode de novo.")
    escrever("Horário", alvo.strftime("%H:%M"), apagar=5)
    tocar("Ligar lembrete")
    esperar("Allow", 30)
    foto("permissao")
    tocar("Allow")
    esperar("Lembrete ligado para perto das", 30)
    foto("lembrete-ligado")
    adb("shell", "input", "keyevent", "KEYCODE_HOME")
    fim = time.time() + 600
    while time.time() < fim:
        if "Seu lembrete está disponível" in adb("shell", "dumpsys", "notification", "--noredact"):
            chegou = adb("shell", "date", "+%H:%M:%S").strip()
            print(f"ok: lembrete marcado para {alvo:%H:%M} chegou às {chegou}", flush=True)
            adb("shell", "cmd", "statusbar", "expand-notifications")
            time.sleep(2)
            foto("aviso")
            adb("shell", "cmd", "statusbar", "collapse")
            return
        time.sleep(5)
    print(adb("shell", "dumpsys", "alarm")[:200])
    raise SystemExit("O lembrete não chegou em 10 minutos.")


def main() -> None:
    adb("shell", "settings", "put", "system", "screen_off_timeout", "1800000")
    adb("install", "-r", sys.argv[1])
    abrir()
    tocar("Criar conta")
    escrever("Como quer ser chamado(a)", "Teste")
    escrever("E-mail", "simulador@exemplo.com")
    escrever("Senha (mínimo 10 caracteres)", "teste-local-1222")
    tocar("Confirmo que tenho 18 anos ou mais.")
    tocar("Li e aceito os termos de uso e o aviso de privacidade.")
    tocar("Criar conta", "Button")
    esperar("Olá, Teste")

    tocar("Fazer o check-in de hoje")
    tocar("Aceito o uso dos meus registros")
    esperar("Como esteve seu foco?")
    reabrir_do_zero()
    esperar("Olá, Teste")

    lembrete_toca()

    modo_aviao(True)
    reabrir_do_zero()
    esperar("Olá, Teste", 90)
    foto("aberto-sem-internet")
    tocar("Fazer o check-in sem internet")
    for opcao in (
        "Como esteve seu foco?: 4 · Bom",
        "E sua disposição?: 3 · Médio",
        "Como você se sentiu?: Calmo(a)",
        "Quanto dormiu?: 7 a 8 h",
        "Como foi a execução do que planejou?: Fiz parte",
    ):
        tocar(opcao)
    tocar("Salvar check-in")
    esperar("ficou guardado neste aparelho")
    foto("guardado")

    reabrir_do_zero()
    esperar("Check-in de hoje feito (guardado no aparelho)", 90)
    if checkins_no_banco() != "0|":
        raise SystemExit("O check-in chegou ao banco sem internet: o modo avião não funcionou.")

    modo_aviao(False)
    fim = time.time() + 180
    while checkins_no_banco() != "1|4":
        if time.time() > fim:
            raise SystemExit(f"O check-in não foi enviado depois que a internet voltou. Banco: {checkins_no_banco()}")
        time.sleep(3)
    print("ok: check-in enviado sozinho", flush=True)
    esperar("Olá, Teste")
    foto("enviado")
    print("Fluxo sem internet conferido.")


os.makedirs(PASTA, exist_ok=True)
largura, altura = map(int, re.findall(r"\d+", adb("shell", "wm", "size"))[-2:])
try:
    main()
except BaseException:
    foto("falha")
    raise
finally:
    with open(f"{PASTA}/log.txt", "w") as f:
        f.write(adb("logcat", "-d", "-s", "AndroidRuntime:E", "ReactNativeJS:V"))

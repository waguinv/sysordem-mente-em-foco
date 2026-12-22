import { diaDaSemana, formatarData, ROTULO_NOTA } from "@mef/shared";
import { StyleSheet, Text, View } from "react-native";

import { cores, espaco, fonte } from "../theme";

const ALTURA = 100;

/**
 * Sete colunas (um dia cada), escala fixa de 1 a 5. O valor vai escrito em cada barra, então a leitura
 * não depende de cor nem de toque. Dia sem registro aparece como "–", nunca como zero.
 */
export function BarrasSemana({ titulo, resumo, dias }: { titulo: string; resumo: string; dias: { date: string; valor: number | null }[] }) {
  return (
    <View style={estilos.cartao}>
      <Text accessibilityRole="header" style={estilos.titulo}>{titulo}</Text>
      <Text style={estilos.resumo}>{resumo}</Text>
      <View style={estilos.grafico}>
        {dias.map((d) => (
          <View
            key={d.date}
            accessible
            accessibilityRole="image"
            accessibilityLabel={`${titulo}, ${formatarData(d.date)}: ${d.valor === null ? "sem registro" : `${d.valor} de 5, ${ROTULO_NOTA[d.valor as 1].toLowerCase()}`}`}
            style={estilos.coluna}
          >
            <View style={estilos.area}>
              <Text style={d.valor === null ? estilos.vazio : estilos.valor}>{d.valor ?? "–"}</Text>
              {d.valor === null ? null : <View style={[estilos.barra, { height: (d.valor / 5) * ALTURA }]} />}
            </View>
            <Text style={estilos.dia}>{diaDaSemana(d.date)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: cores.superficie, borderRadius: 12, padding: espaco.md, marginBottom: espaco.md, borderWidth: 1, borderColor: cores.borda },
  titulo: { fontSize: fonte.normal, fontWeight: "700", color: cores.texto },
  resumo: { fontSize: fonte.pequena, color: cores.textoSuave, marginTop: espaco.xs, marginBottom: espaco.sm },
  grafico: { flexDirection: "row" },
  coluna: { flex: 1, alignItems: "center" },
  area: { height: ALTURA + 24, width: "100%", alignItems: "center", justifyContent: "flex-end", borderBottomWidth: 1, borderBottomColor: cores.borda },
  barra: { width: 20, backgroundColor: cores.primaria, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  valor: { fontSize: fonte.pequena, fontWeight: "600", color: cores.texto, marginBottom: 2 },
  vazio: { fontSize: fonte.pequena, color: cores.textoSuave, marginBottom: 2 },
  dia: { fontSize: fonte.pequena, color: cores.textoSuave, marginTop: espaco.xs },
});

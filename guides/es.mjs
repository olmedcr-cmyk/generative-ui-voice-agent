// Textos en español de las guías. Con esto, cada figura genera además su página <slug>-es.html
// (la que usa la web en /es). El dibujo es el mismo; solo cambian los pasos y los rótulos.
export const UI_ES = { hint: "Elige un paso, o usa las flechas", step: "Paso", of: "de", guide: "guía de NovaMart", keys: "las flechas cambian de paso" };

export const GUIDES_ES = {
  headphones: {
    label: "Nova Headphones X1. En el auricular derecho están el botón redondo de encendido, la luz de estado encima, el interruptor de cancelación de ruido y el puerto USB-C de carga; al lado hay un cable de carga y un teléfono con la lista de Bluetooth. Los cuatro pasos cargan los auriculares, los encienden, los emparejan con el teléfono y activan la cancelación de ruido.",
    steps: [
      { title: "Cárgalos primero", text: "Conecta el cable USB-C al auricular derecho. La luz está roja mientras cargan y se pone verde cuando están llenos. Una carga completa da unas treinta horas.", readout: "cargando" },
      { title: "Enciéndelos", text: "Desconecta el cable. Mantén pulsado dos segundos el botón redondo del auricular derecho, hasta que la luz se ponga verde.", readout: "encendidos" },
      { title: "Emparéjalos con el teléfono", text: "Sigue pulsando el mismo botón cinco segundos, hasta que la luz parpadee en azul. Luego abre Bluetooth en el teléfono y elige Nova Headphones X1.", readout: "emparejando" },
      { title: "Activa la cancelación de ruido", text: "Sube el interruptor que hay encima del puerto de carga. Bájalo otra vez para oír lo que te rodea.", readout: "cancelación de ruido activada" },
    ],
  },
  "hard-drive": {
    label: "Disco duro portátil Nova Drive 2TB con la tapa quitada: plato, brazo con el cabezal, rampa de aparcado, luz de estado y cable USB-C. Los cuatro pasos conectan el cable al disco, lo enchufan al ordenador, esperan a la luz fija y lo expulsan antes de desenchufar.",
    steps: [
      { title: "Conecta el cable al disco", text: "Mete el cable USB-C en el puerto del lado corto del disco hasta que haga clic.", readout: "cable al disco" },
      { title: "Enchúfalo al ordenador", text: "Conecta el otro extremo a un puerto USB-C del ordenador. El disco se alimenta del ordenador, así que no tiene botón de encendido.", readout: "con corriente" },
      { title: "Espera a la luz fija", text: "La luz fija indica que el disco está listo y aparece como Nova Drive en el ordenador. Si parpadea, está leyendo o escribiendo.", readout: "listo" },
      { title: "Expúlsalo antes de desenchufar", text: "Elige primero Expulsar en el ordenador. El cabezal se aparca, el disco se para y la luz se apaga. Entonces saca el cable.", readout: "se puede desenchufar" },
    ],
  },
  charger: {
    label: "Cargador de pared Nova Charge 65 de sesenta y cinco vatios, con clavijas plegables, junto a un enchufe, un cable USB-C y una tableta con el indicador de batería. Los cuatro pasos despliegan las clavijas, lo enchufan a la pared, conectan el dispositivo y muestran la carga.",
    steps: [
      { title: "Despliega las clavijas", text: "Saca las dos clavijas metálicas de la parte de atrás del cargador hasta que hagan clic.", readout: "clavijas fuera" },
      { title: "Enchúfalo a la pared", text: "Mete el cargador en un enchufe. La lucecita del cargador se enciende cuando tiene corriente.", readout: "con corriente" },
      { title: "Conecta tu dispositivo", text: "Conecta el cable USB-C al cargador y luego al dispositivo. Cualquiera de los dos extremos vale para cualquiera de los dos puertos.", readout: "conectado" },
      { title: "Cargando", text: "El dispositivo indica que está cargando. Nova Charge 65 da hasta sesenta y cinco vatios y baja el ritmo solo cuando la batería se va llenando. Para desenchufar, tira del cargador, no del cable.", readout: "cargando" },
    ],
  },
};

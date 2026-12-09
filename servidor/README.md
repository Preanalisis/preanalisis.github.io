# Servidor de publicación (Vercel)

`api/publicar.js` recibe el archivo de un consultor desde el configurador y lo guarda en `consultores/`.
Se despliega en Vercel (proyecto `preanalisis-publicar`) junto con una copia de `configurador/personalizar.js`.

Variables de entorno del proyecto en Vercel:
- `CODIGO_EQUIPO`: el código que reparte Nicol a sus compañeros. Para cambiarlo, edítalo en Vercel → Settings → Environment Variables y vuelve a desplegar.
- `GITHUB_TOKEN`: token *fine-grained* de GitHub, solo para este repositorio, con permisos **Contents: Read and write** e **Issues: Read and write**.

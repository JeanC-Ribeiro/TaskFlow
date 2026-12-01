
function verificarAutenticacao(req, res, next) {
    if (!req.session || !req.session.userId) {
        return res.status(401).json({
            erro: 'Acesso não autorizado. Faça login para continuar.'
        });
    }

    next();
}

module.exports = verificarAutenticacao;
